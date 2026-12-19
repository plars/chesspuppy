import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../vendor/chess.js';
import * as d from '../lib/drill.js';

const tricks = JSON.parse(readFileSync(new URL('../data/tricks.json', import.meta.url)));

test('every trick line is legal; mating lines end in mate, defended lines have no blunder', () => {
  for (const t of tricks) {
    assert.ok(['white', 'black'].includes(t.attacker), t.name);
    assert.ok(t.about.length > 80, `${t.name}: about text`);
    for (const line of t.lines) {
      const chess = new Chess();
      for (const m of line.moves.split(' ')) assert.ok(chess.move(m.replace(/\?\?$/, '')), `${line.name}: ${m}`);
      if (/Mating line$/.test(line.name)) {
        assert.ok(chess.isCheckmate(), `${line.name} ends in mate`);
        assert.equal(chess.turn() === 'w' ? 'black' : 'white', t.attacker, `${line.name}: the attacker mates`);
      } else {
        assert.ok(!chess.isCheckmate(), `${line.name} doesn't end in mate`);
        if (/Defended$/.test(line.name)) assert.ok(!line.moves.includes('??'), `${line.name} has no blunder`);
      }
    }
    // every line asks the attacker for at least one move the others don't, so each shows as its own variation
    const tree = d.trickTree(t);
    assert.equal(d.variationsIn(tree, [], t.attacker).length, t.lines.length, `${t.name}: all lines listed for the attacker`);
    for (const moves of Object.keys(t.notes ?? {})) assert.ok(d.nodeAt(tree, moves.split(' ')), `${t.name}: note for ${moves}`);
  }
});

test('trick trees: blunders are offered to the attacker, never to the defender', () => {
  const scholar = d.trickTree(tricks.find((t) => t.name === "Scholar's Mate"));
  const at = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4'];
  assert.ok(d.nodeAt(scholar, [...at, 'Nf6']).bad);
  assert.deepEqual(d.bookMoves(d.nodeAt(scholar, at), at, 'black').sort(), ['g6']);
  assert.deepEqual(d.bookMoves(d.nodeAt(scholar, at), at, 'black', false), ['g6']);
  assert.deepEqual(d.bookMoves(d.nodeAt(scholar, at), at, 'white').sort(), ['Nf6', 'g6']);
  assert.deepEqual(d.variationsIn(scholar, [], 'white').map((v) => v.name).sort(),
    ["Scholar's Mate: Defended", "Scholar's Mate: Mating line"]);
  assert.deepEqual(d.variationsIn(scholar, [], 'black').map((v) => v.name), ["Scholar's Mate: Defended"]);
});
