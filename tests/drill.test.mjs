import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTree, parseTsv } from '../scripts/build-tree.mjs';
import * as d from '../lib/drill.js';

const tree = buildTree(parseTsv(`eco\tname\tpgn
C50\tItalian Game\t1. e4 e5 2. Nf3 Nc6 3. Bc4
C55\tTwo Knights\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5
C50\tGiuoco Piano\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3`));
const italian = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'];

test('navigation and names', () => {
  assert.equal(d.sideToMove([]), 'white');
  assert.equal(d.sideToMove(italian), 'black');
  assert.deepEqual(d.nameAt(tree, [...italian, 'Nf6']), { name: 'Italian Game', eco: 'C50' });
  assert.deepEqual(d.listOpenings(tree).map((o) => o.name), ['Italian Game', 'Two Knights', 'Giuoco Piano']);
});

test('counts user positions and prefers due branches', () => {
  const node = d.nodeAt(tree, italian);
  // White to move after Nf6 and after Bc5: two positions, both new so due.
  assert.deepEqual(d.countPositions(node, italian, 'white', {}, 0), { total: 2, due: 2 });
  const progress = { [d.keyOf([...italian, 'Nf6'])]: d.grade(undefined, true, 0) };
  for (let i = 0; i < 10; i++)
    assert.equal(d.pickOpponentMove(node, italian, 'white', progress, 1, Math.random), 'Bc5');
  assert.equal(d.pickOpponentMove(d.nodeAt(tree, [...italian, 'Nf6', 'Ng5']), [], 'white', {}, 0), null);
});

test('named variation tree', () => {
  const t = d.namedTree(tree, italian);
  assert.equal(t.name, 'Italian Game');
  assert.deepEqual(t.kids.map((k) => [k.name, k.path.length]), [['Two Knights', 7], ['Giuoco Piano', 7]]);
  assert.equal(d.namedTree(tree, ['e4']).kids[0].name, 'Italian Game'); // unnamed root, named descendants
});

test('names for upcoming moves', () => {
  const t = buildTree(parseTsv(`eco\tname\tpgn
C50\tItalian Game\t1. e4 e5 2. Nf3 Nc6 3. Bc4
C55\tItalian Game: Two Knights Defense\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6
C57\tItalian Game: Two Knights Defense, Knight Attack\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5
C57\tItalian Game: Two Knights Defense, Fritz Variation\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nd4
C55\tFour Knights Game: Italian Variation\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Nc3`));
  const tk = [...italian, 'Nf6'];
  // shallowest name under Ng5 is Knight Attack (ply 9), not the deeper Fritz Variation
  assert.equal(d.nearestName(d.nodeAt(t, [...tk, 'Ng5'])).name, 'Italian Game: Two Knights Defense, Knight Attack');
  assert.equal(d.nearestName(d.nodeAt(t, tk)).name, 'Italian Game: Two Knights Defense');
  assert.equal(d.nearestName({ c: { a: {} } }), null);
  const ctx = 'Italian Game: Two Knights Defense';
  assert.equal(d.shortName('Italian Game: Two Knights Defense, Knight Attack', ctx), 'Knight Attack');
  assert.equal(d.shortName('Italian Game: Giuoco Pianissimo', ctx), 'Giuoco Pianissimo');
  assert.equal(d.shortName('Four Knights Game: Italian Variation', ctx), 'Four Knights Game: Italian Variation');
  assert.equal(d.shortName('Italian Game', 'Italian Game'), 'Italian Game');
});

test('grade moves boxes', () => {
  const a = d.grade(undefined, true, 0);
  assert.equal(a.box, 1);
  assert.equal(a.due, d.INTERVALS[1]);
  assert.deepEqual(d.grade({ box: 4, due: 0 }, false, 5), { box: 0, due: 5, misses: 1 });
  assert.equal(d.grade({ box: 5 }, true, 0).box, 5);
});

test('progress summary and weak positions', () => {
  const miss = (e) => d.grade(e, false, 0);
  const progress = {
    '': d.grade(d.grade(undefined, true, 0), true, 0), // white, learned
    'e4': miss(miss(undefined)), // black, missed twice
    'e4 e5': d.grade(miss(undefined), true, 0), // white, missed once, now box 1
  };
  assert.deepEqual(d.summary(progress), {
    white: { seen: 2, learned: 1, missed: 1 },
    black: { seen: 1, learned: 0, missed: 1 },
  });
  assert.deepEqual(d.weakPositions(progress).map((w) => [w.path, w.misses]), [[['e4'], 2], [['e4', 'e5'], 1]]);
  assert.equal(d.formatLine(['e4', 'e5', 'Nf3']), '1. e4 e5 2. Nf3');
  assert.equal(d.formatLine(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5'], 5), '3... Nf6 4. Ng5');
});

test('recommended sides on the real opening list', async () => {
  const { readFileSync } = await import('node:fs');
  const sides = d.recommendedSides(d.listOpenings(JSON.parse(readFileSync('data/tree.json'))));
  const expect = {
    'Caro-Kann Defense': 'black', 'Sicilian Defense': 'black', "King's Indian Defense": 'black',
    "Queen's Gambit Declined": 'black', 'Englund Gambit': 'black', 'Benko Gambit': 'black',
    'Italian Game': 'white', 'Ruy Lopez': 'white', "King's Gambit": 'white',
    'London System': 'white', "King's Indian Attack": 'white', 'English Opening': 'white',
  };
  for (const [name, side] of Object.entries(expect)) assert.equal(sides.get(name), side, name);
});
