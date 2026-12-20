import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Chess } from '../vendor/chess.js';
import * as d from '../lib/drill.js';
import { noteProblem, noteShapes, noteText, slugOf } from '../lib/notes.js';

const book = JSON.parse(fs.readFileSync('data/tree.json'));
d.addStats(book, JSON.parse(fs.readFileSync('data/stats.json'))); // main moves follow game counts, as in the app
const index = JSON.parse(fs.readFileSync('data/notes/index.json'));
const files = fs.readdirSync('data/notes').filter((f) => f !== 'index.json').map((f) => f.replace(/\.json$/, ''));

test('notes: the index lists exactly the note files, named after real families', () => {
  assert.deepEqual([...index].sort(), files.sort());
  const families = new Set();
  const walk = (n) => { if (n.n) families.add(slugOf(d.groupOf(n.n))); Object.values(n.c ?? {}).forEach(walk); };
  walk(book);
  for (const f of files) assert.ok(f === 'common' || families.has(f), `${f} is not a family`);
});

test('notes: every note is on a book move, well formed, with marks the position makes sense of', () => {
  const seen = new Map();
  for (const f of files) {
    for (const [moves, x] of Object.entries(JSON.parse(fs.readFileSync(`data/notes/${f}.json`)))) {
      const where = `${f}: ${moves}`;
      assert.ok(d.nodeAt(book, moves.split(' ')), `${where}: not in the book`);
      assert.equal(noteProblem(x), '', where);
      // the same moves noted in two files must say the same thing: whichever loads last wins
      if (seen.has(moves)) assert.deepEqual(seen.get(moves), x, `${where}: differs from another file`);
      seen.set(moves, x);
      const chess = new Chess();
      for (const m of moves.split(' ')) chess.move(m);
      for (const a of x.ar ?? []) {
        const from = chess.get(a.slice(0, 2));
        assert.ok(from, `${where}: arrow ${a} starts on an empty square`);
        // along a line: own pieces may stand in between (a battery like queen behind bishop), and one of the
        // other side's (a pin, like Bg5 through the knight on f6 to the queen)
        const [f0, r0, f1, r1] = [a.charCodeAt(0), +a[1], a.charCodeAt(2), +a[3]];
        const df = Math.sign(f1 - f0), dr = Math.sign(r1 - r0);
        if (f0 !== f1 && r0 !== r1 && Math.abs(f1 - f0) !== Math.abs(r1 - r0)) continue; // a knight's jump
        let theirs = 0;
        for (let f = f0 + df, r = r0 + dr; f !== f1 || r !== r1; f += df, r += dr) {
          const p = chess.get(String.fromCharCode(f) + r);
          if (p && p.color !== from.color) theirs++;
        }
        assert.ok(theirs <= 1, `${where}: arrow ${a} passes through ${theirs} of the other side's pieces`);
      }
    }
  }
});

test('notes: text and board marks', () => {
  assert.equal(slugOf("Queen's Gambit Declined"), 'queen-s-gambit-declined');
  assert.equal(slugOf('Réti Opening'), 'reti-opening');
  assert.equal(noteText('plain'), 'plain');
  assert.equal(noteText({ t: 'x' }), 'x');
  const theirs = noteShapes({ t: 'x', sq: ['f7'], ar: ['c4f7'] }, false);
  assert.equal(theirs[0].orig, 'f7');
  assert.match(theirs[0].customSvg.html, /<path/);
  assert.deepEqual(theirs[1], { orig: 'c4', dest: 'f7', brush: 'paleRed' });
  assert.deepEqual(noteShapes({ t: 'x', sq: ['f7'] }, true), [{ orig: 'f7', brush: 'green' }]);
  assert.deepEqual(noteShapes('plain', true), []);
  assert.match(noteProblem({ t: 'x', sq: ['i9'] }), /square/);
  assert.match(noteProblem({ t: 'x', ar: ['c4c4'] }), /arrow/);
  assert.match(noteProblem({ t: 'x', extra: 1 }), /unknown/);
});

test('notes: every drill can load its notes, and a family with a file has them all', () => {
  // A drill loads common.json, its own family's file and the files of the openings named along its lines
  // (as app.js startDrill does); a note kept anywhere else is never shown.
  const all = Object.fromEntries(files.map((f) => [f, JSON.parse(fs.readFileSync(`data/notes/${f}.json`))]));
  for (const g of d.groupOpenings(d.listOpenings(book))) {
    const f = slugOf(g.name);
    const missing = new Set(), elsewhere = new Set();
    for (const side of ['white', 'black']) {
      const vars = d.variationsIn(book, g.root.path, side, false);
      const loaded = ['common', f, ...[...d.groupsAlong(book, vars.map((v) => v.path))].map(slugOf)];
      const own = Object.assign({}, ...loaded.map((x) => all[x] ?? {}));
      for (const v of vars) {
        for (let i = 1; i <= v.path.length; i++) {
          const k = d.keyOf(v.path.slice(0, i));
          if (own[k]) continue;
          if (files.some((o) => all[o][k])) elsewhere.add(k);
          else missing.add(k);
        }
      }
    }
    assert.deepEqual([...elsewhere], [], `${g.name}: notes in a file its drill doesn't load, move them to common.json`);
    if (all[f]) assert.deepEqual([...missing], [], `${f}: moves without a note`);
  }
});
