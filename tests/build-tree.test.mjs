import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTsv, buildTree, stats } from '../scripts/build-tree.mjs';

const tsv = `eco\tname\tpgn
C50\tItalian Game\t1. e4 e5 2. Nf3 Nc6 3. Bc4
C55\tItalian Game: Two Knights Defense\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6
C50\tItalian Game: Giuoco Piano\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5
C50\tDuplicate name ignored\t1. e4 e5 2. Nf3 Nc6 3. Bc4`;

test('merges lines into a tree with named branch points', () => {
  const tree = buildTree(parseTsv(tsv));
  const italian = tree.c.e4.c.e5.c.Nf3.c.Nc6.c.Bc4;
  assert.equal(italian.n, 'Italian Game');
  assert.deepEqual(Object.keys(italian.c), ['Nf6', 'Bc5']);
  assert.equal(italian.c.Nf6.e, 'C55');
  assert.equal(tree.c.e4.n, undefined); // unnamed intermediate node
  assert.deepEqual(stats(tree), { nodes: 7, named: 3, leaves: 2, maxDepthPlies: 6 });
});

test('rejects illegal moves and bad headers', () => {
  assert.throws(() => buildTree([{ eco: 'X', name: 'bad', pgn: '1. e5' }]));
  assert.throws(() => parseTsv('wrong\theader\n'));
});
