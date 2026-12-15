import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { explainMove } from '../lib/explain.js';

/** The explanation of each move along a line, keyed by "index san" so repeated moves stay apart. */
function along(line) {
  const c = new Chess(), out = {};
  line.split(' ').forEach((san, i) => { out[`${i} ${san}`] = explainMove(c, san); c.move(san); });
  return out;
}

test('development, the center and threats', () => {
  const w = along('e4 e5 Nf3 Nc6 Bb5 a6 Ba4');
  assert.match(w['0 e4'], /^Stakes a claim in the center/);
  assert.equal(w['2 Nf3'], 'Develops the knight, attacks the pawn on e5 and eyes the center (d4 and e5).');
  assert.match(w['3 Nc6'], /defends the pawn on e5/i);
  assert.match(w['5 a6'], /attacks the bishop on b5/i);
  assert.equal(w['6 Ba4'], 'Moves the bishop out of attack.');
});

test('castling, pins, fianchetto, gambits and captures', () => {
  assert.match(along('d4 d5 c4 e6 Nc3 Nf6 Bg5')['6 Bg5'], /pins the knight on f6 to the queen/i);
  assert.match(along('d4 d5 c4')['2 c4'], /offers a pawn \(a gambit\)/i);
  const kid = along('d4 Nf6 c4 g6 Nc3 Bg7');
  assert.match(kid['3 g6'], /fianchetto the bishop on g7/i);
  assert.match(kid['5 Bg7'], /^Fianchettoes the bishop/);
  const it = along('e4 e5 Nf3 Nc6 Bc4 Nf6 O-O Bc5 c3 d6 d4 exd4 cxd4');
  assert.match(it['4 Bc4'], /clears the way to castle/i);
  assert.match(it['6 O-O'], /^Castles/);
  assert.match(it['11 exd4'], /^Takes the pawn on d4/);
  assert.match(it['12 cxd4'], /^Recaptures on d4/);
  assert.match(along('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+')['11 Bb4+'], /gives check/i);
});

test('every explanation is one capitalized sentence, or empty', () => {
  for (const s of Object.values(along('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O'))) {
    assert.ok(s === '' || /^[A-Z].*\.$/.test(s), s);
  }
});

test('f7 targets and answering check', () => {
  const it = along('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 Bxf7+ Ke7');
  assert.match(it['4 Bc4'], /aims at the weak f7 pawn/i);
  assert.match(it['6 Ng5'], /aims at the weak f7 pawn/i);
  assert.match(it['9 Ke7'], /^Steps out of check/);
});

test('as a goal: instructions that do not name the move', () => {
  const c = new Chess();
  for (const s of ['e4', 'e5']) c.move(s);
  assert.equal(explainMove(c, 'Nf3', true), 'Develop the knight, attack the pawn on e5 and eye the center (d4 and e5).');
  const k = new Chess();
  for (const s of ['d4', 'Nf6', 'c4']) k.move(s);
  assert.equal(explainMove(k, 'g6'), 'Makes room to fianchetto the bishop on g7 and opens lines for the bishop on f8.');
  for (const s of ['g6', 'Nc3']) k.move(s);
  assert.match(explainMove(k, 'Bg7'), /^Fianchettoes the bishop/);
  assert.match(explainMove(k, 'Bg7', true), /^Fianchetto the bishop/);
});
