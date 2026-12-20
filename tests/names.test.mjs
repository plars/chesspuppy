import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameProblem, isProfane, tidyName } from '../lib/names.js';

test('names: blocked however they are spelled', () => {
  for (const n of ['fuck', 'FuckFace', 'f.u.c.k', 'sh1t', 'shiiit', 'fuuuck', 'B1tch', 'a$$hole', 'big ass', 'Dick',
    'n1gger', 'xX_slut_Xx', 'p0rnking', 'f u c k']) assert.ok(isProfane(n), n);
});

test('names: ordinary names that contain a blocked word pass', () => {
  for (const n of ['Cassandra', 'Scunthorpe', 'Hancock', 'Charles Dickens', 'Bassett', 'Pistachio', 'Grape Ape',
    'Matt', 'Titan', 'Assad', 'Sussex', 'Hoang', 'Paul', 'Kasparov fan', 'Bob', 'Kirk', 'Ana', 'Anna-Lise', 'Dickson', 'Therapist']) {
    assert.equal(isProfane(n), false, n);
  }
});

test('names: shape rules', () => {
  assert.equal(tidyName('  Magnus   C  '), 'Magnus C');
  assert.equal(nameProblem('  Magnus   C  '), '');
  assert.equal(nameProblem('Zoë'), '');
  assert.match(nameProblem('a'), /at least/);
  assert.match(nameProblem('x'.repeat(25)), /at most/);
  assert.match(nameProblem('<script>'), /letters/);
  assert.match(nameProblem('-dash'), /letters/);
  assert.match(nameProblem('shithead'), /different/);
});
