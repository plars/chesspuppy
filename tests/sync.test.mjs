import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeProgress, countChanged, mergeSettings } from '../lib/sync.js';

test('progress merge keeps the most recent answer per position', () => {
  const local = { a: { box: 2, due: 9, misses: 0, t: 200 }, b: { box: 0, due: 1, misses: 1, t: 50 }, legacy: { box: 1, due: 3 } };
  const remote = { a: { box: 0, due: 5, misses: 1, t: 100 }, b: { box: 3, due: 7, misses: 1, t: 300 }, c: { box: 1, due: 2, misses: 0, t: 10 } };
  const m = mergeProgress(local, remote);
  assert.equal(m.a.box, 2); // local newer
  assert.equal(m.b.box, 3); // remote newer
  assert.equal(m.c.box, 1); // only remote
  assert.equal(m.legacy.box, 1); // only local, no timestamp
  assert.deepEqual(mergeProgress(local, null), local);
  assert.equal(countChanged(m, remote), 2); // a (local won) and legacy (missing remotely)
  assert.equal(countChanged(remote, remote), 0);
});

test('settings merge as one unit', () => {
  assert.equal(mergeSettings({ side: 'white', t: 5 }, { side: 'black', t: 9 }).side, 'black');
  assert.equal(mergeSettings({ side: 'white', t: 9 }, { side: 'black', t: 5 }).side, 'white');
  assert.equal(mergeSettings({ side: 'white' }, undefined).side, 'white');
});
