import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildTree, parseTsv } from '../scripts/build-tree.mjs';
import { parseMoves, searchByMoves, namedAlong } from '../lib/search.js';
import { listOpenings } from '../lib/drill.js';

const tree = buildTree(parseTsv(`eco\tname\tpgn
C50\tItalian Game\t1. e4 e5 2. Nf3 Nc6 3. Bc4
C55\tTwo Knights\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5
C50\tGiuoco Piano\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5
B20\tSicilian Defense\t1. e4 c5`));

test('parseMoves: moves with numbers, case and marks; names and ECO codes are not moves', () => {
  assert.deepEqual(parseMoves('1.e4 c5 2. Nf3'), ['e4', 'c5', 'Nf3']);
  assert.deepEqual(parseMoves('1. e4 e5 2... Nf3 Nc6 3. Bb5+'), ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
  assert.deepEqual(parseMoves('0-0!! O-O-O'), ['O-O', 'O-O-O']);
  assert.deepEqual(parseMoves('exd5 e8=Q'), ['exd5', 'e8=Q']);
  assert.equal(parseMoves(''), null);
  assert.equal(parseMoves('Sicilian'), null);
  assert.equal(parseMoves('Italian Game'), null);
  assert.equal(parseMoves('B90'), null);
  assert.equal(parseMoves('e4 e5 hello'), null);
  // a move still being typed is left out
  for (const s of ['e4 c5 2', 'e4 c5 2.', 'e4 c5 2.N', 'e4 c5 Nf', 'e4 c5 c']) assert.deepEqual(parseMoves(s), ['e4', 'c5'], s);
  // every book move is recognized, including check/mate marks
  const book = JSON.parse(fs.readFileSync(new URL('../data/tree.json', import.meta.url)));
  const seen = new Set();
  const walk = (node) => { for (const [san, kid] of Object.entries(node.c ?? {})) { seen.add(san); walk(kid); } };
  walk(book);
  for (const san of seen) assert.deepEqual(parseMoves(san), [san.replace(/[+#!?]+$/g, '').replace(/0/g, 'O')], san);
});

test('searchByMoves: finds the line, its opening and the named lines below it', () => {
  const openings = listOpenings(tree);
  const r = searchByMoves(tree, openings, parseMoves('1. e4 e5 2. Nf3 Nc6 3. Bc4'));
  assert.equal(r.path.join(' '), 'e4 e5 Nf3 Nc6 Bc4');
  assert.equal(r.named.name, 'Italian Game');
  assert.deepEqual(r.below.map((o) => o.name), ['Two Knights', 'Giuoco Piano']);
  const sic = searchByMoves(tree, openings, parseMoves('e4 c5'));
  assert.equal(sic.named.name, 'Sicilian Defense');
  assert.equal(sic.below.length, 0);
  // a move past the opening's name still reports the nearest named opening
  const deeper = searchByMoves(tree, openings, parseMoves('e4 e5 Nf3 Nc6 Bc4 Nf6'));
  assert.equal(deeper.named.name, 'Italian Game');
  assert.equal(deeper.named.path.join(' '), 'e4 e5 Nf3 Nc6 Bc4');
  assert.deepEqual(deeper.below.map((o) => o.name), ['Two Knights']);
  assert.equal(namedAlong(tree, ['e4', 'c5']).name, 'Sicilian Defense');
  assert.equal(searchByMoves(tree, openings, ['e4', 'e6']), null); // not a line in the book
  assert.equal(searchByMoves(tree, openings, ['nf3']), null);
});

test('searchByMoves: a pawn and a bishop capture on the same square are told apart; otherwise case is free', () => {
  const t = { c: { Bxc3: { n: 'Bishop' }, bxc3: { n: 'Pawn' }, Nf3: { n: 'Knight' } } };
  const name = (s) => searchByMoves(t, [], parseMoves(s)).named.name;
  assert.deepEqual(['bxc3', 'Bxc3', 'nf3', 'NF3'].map(name), ['Pawn', 'Bishop', 'Knight', 'Knight']);
});
