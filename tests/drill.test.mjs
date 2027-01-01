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

test('variation states, targets and deviations', () => {
  const vars = d.variationsIn(tree, italian, 'white');
  assert.deepEqual(vars.map((v) => v.name), ['Two Knights', 'Giuoco Piano']); // Italian Game lies inside both
  assert.equal(d.variationsIn(tree, ['h4'], 'white').length, 0); // not in the tree
  const tk = vars[0].path;
  assert.deepEqual(d.yourPositions(tree, tk, 'white'), ['', 'e4 e5', 'e4 e5 Nf3 Nc6', d.keyOf(italian.concat('Nf6'))]);
  const ok = d.grade(undefined, true, 0); // box 1, due in ~3 days
  const learnedTrunk = Object.fromEntries(d.yourPositions(tree, italian, 'white').map((k) => [k, ok]));
  assert.deepEqual(d.variationState(tree, tk, 'white', {}, 0), { state: 'new', total: 4, todo: 4, learned: false, practiced: false });
  assert.deepEqual(d.variationState(tree, tk, 'white', learnedTrunk, 1), { state: 'learning', total: 4, todo: 1, learned: false, practiced: false });
  assert.equal(d.variationState(tree, italian, 'white', learnedTrunk, 1).state, 'learned');
  assert.equal(d.variationState(tree, italian, 'white', learnedTrunk, 4 * 86400000).state, 'review');
  const learnedTk = { ...learnedTrunk, [d.keyOf([...italian, 'Nf6'])]: ok };
  assert.deepEqual(d.tally(tree, vars, 'white', learnedTk, 1), { learned: 1, practiced: 1, review: 0 });
  // moves played with hints count as learned, not practiced, and stay due
  const hinted = Object.fromEntries(Object.keys(learnedTk).map((k) => [k, d.seenWithHint(undefined, 1)]));
  assert.deepEqual(d.tally(tree, vars, 'white', hinted, 1), { learned: 1, practiced: 0, review: 0 });
  assert.equal(d.variationState(tree, tk, 'white', hinted, 1).state, 'learning');
  // Per variation: the Giuoco Piano isn't started by the Two Knights' moves it shares (1.e4, 2.Nf3, 3.Bc4).
  const own = d.ownPositions(tree, vars, 'white');
  const gp = vars[1].path;
  assert.equal(d.variationState(tree, gp, 'white', hinted, 1).state, 'learning'); // without own: any move counts
  assert.equal(d.variationState(tree, gp, 'white', hinted, 1, own.get(d.keyOf(gp))).state, 'new');
  assert.equal(d.seenWithHint(ok, 5), ok); // an existing entry is left alone
  assert.equal(d.grade(d.seenWithHint(undefined, 1), true, 2).box, 1); // then right without a hint: practiced
  assert.equal(d.pickTarget(tree, vars, 'white', {}, 0).name, 'Two Knights'); // all new: first one
  assert.equal(d.pickTarget(tree, vars, 'white', learnedTk, 1).name, 'Giuoco Piano'); // skips learned
  assert.equal(d.pickTarget(tree, vars, 'white', { ...learnedTk, [d.keyOf(tk.slice(0, 2))]: d.grade(ok, false, 1) }, 1).name,
    'Two Knights'); // a miss makes it half-learned again, which comes first
  const node = d.nodeAt(tree, italian);
  assert.equal(d.deviationMove(node, italian, 'Bc5', 'white', {}, 0, 0.5, () => 0.9), null); // roll missed
  assert.equal(d.deviationMove(node, italian, 'Bc5', 'white', {}, 0, 0.5, () => 0.1), 'Nf6');
  assert.equal(d.deviationMove(d.nodeAt(tree, [...italian, 'Nf6']), [...italian, 'Nf6'], 'Ng5', 'white', {}, 0, 1), null); // nothing else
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

test('groups openings for the picker', async () => {
  const list = [
    { name: 'Polish Opening', eco: 'A00', path: ['b4'] },
    { name: 'Polish Opening, with d5', eco: 'A00', path: ['b4', 'd5'] },
    { name: 'Polish Opening: Baltic Defense', eco: 'A00', path: ['b4', 'd5', 'Bb2', 'Bf5'] },
    { name: 'Caro-Kann Defense', eco: 'B10', path: ['e4', 'c6'] },
    { name: 'Caro-Kann Defense', eco: 'B12', path: ['e4', 'c6', 'd4'] }, // repeated name deeper
    { name: 'Caro-Kann Defense: Advance Variation', eco: 'B12', path: ['e4', 'c6', 'd4', 'd5', 'e5'] },
  ];
  const g = d.groupOpenings(list);
  assert.deepEqual(g.map((x) => [x.name, x.root.name, x.variations.map((v) => v.name)]), [
    ['Polish Opening', 'Polish Opening', ['Polish Opening, with d5', 'Polish Opening: Baltic Defense']],
    ['Caro-Kann Defense', 'Caro-Kann Defense', ['Caro-Kann Defense: Advance Variation']],
  ]);
  // every opening lands in exactly one group, and the real data makes a manageable list
  const { readFileSync } = await import('node:fs');
  const all = d.listOpenings(JSON.parse(readFileSync('data/tree.json')));
  const real = d.groupOpenings(all);
  assert.ok(real.length < 150, `${real.length} groups`);
  assert.ok(real.every((x) => d.ECO_SECTIONS[x.root.eco[0]]));
  const qg = real.find((x) => x.name === "Queen's Gambit");
  assert.ok(qg.variations.some((v) => v.name.startsWith("Queen's Gambit Declined")));
  assert.equal(real.find((x) => x.root.eco[0] === 'B').name, 'Sicilian Defense'); // biggest first
});

test('grade: memory grows with spaced right answers, a miss weakens it without wiping it', () => {
  const DAY = 864e5;
  const a = d.grade(undefined, true, 0);
  assert.equal(a.box, 1);
  assert.ok(a.s > 3 && a.s < 3.5 && a.due === a.s * DAY);
  // answering again before it's due keeps the level and due date
  assert.deepEqual(d.grade(a, true, 1000), { ...a, t: 1000 });
  const b = d.grade(a, true, a.due);
  assert.ok(b.s > 3 * a.s && b.box === 2);
  // a later right answer counts for more than an on-time one
  assert.ok(d.grade(b, true, b.due + 20 * DAY).s > d.grade(b, true, b.due).s);
  const miss = d.grade(b, false, b.due);
  assert.equal(miss.box, 0);
  assert.equal(miss.misses, 1);
  // right again before it's due: no longer flagged as missed, and some stability won back, once
  const retry = d.grade(miss, true, b.due + 1000);
  assert.ok(retry.box >= 1 && retry.s > miss.s * 1.3 && retry.s < miss.s * 1.5);
  assert.deepEqual(d.grade(retry, true, b.due + 2000), { ...retry, t: b.due + 2000 });
  assert.ok(miss.s < b.s && miss.s > a.s / 2 && miss.d > b.d);
  // older Leitner saves carry over: box 3 waited 7 days
  assert.deepEqual(d.memory({ box: 3, due: 0, misses: 0 }), { s: 7, d: 5 });
  assert.equal(d.memory(d.seenWithHint(undefined, 0)), null);
  assert.equal(d.grade({ box: 4, due: 0 }, false, 5).box, 0);
  // fill: 0 unseen, grows with stability, fades when overdue
  assert.equal(d.fill(undefined, 0), 0);
  assert.ok(d.fill(b, b.due - b.s * DAY) > d.fill(a, 0));
  assert.ok(d.fill(b, b.due + 30 * DAY) < d.fill(b, b.due));
});

test('mastery averages your moves and points at the one you missed', () => {
  const tk = [...italian, 'Nf6', 'Ng5'];
  const keys = d.yourPositions(tree, tk, 'white');
  const right = Object.fromEntries(keys.map((k) => [k, d.grade(undefined, true, 0)]));
  assert.deepEqual(d.mastery(tree, tk, 'white', {}, 0), { fill: 0, weak: null });
  const m = d.mastery(tree, tk, 'white', right, 0);
  assert.ok(m.fill > 0.3 && m.weak === null);
  const slipped = { ...right, [keys[2]]: d.grade(right[keys[2]], false, 0) };
  const m2 = d.mastery(tree, tk, 'white', slipped, 0);
  assert.equal(m2.weak, keys[2]);
  assert.ok(m2.fill < m.fill);
  // with own moves only, practicing the Two Knights leaves the Giuoco Piano's gauge alone
  const gp = [...italian, 'Bc5', 'c3'];
  const vars = [{ path: tk }, { path: gp }];
  const own = d.ownPositions(tree, vars, 'white');
  assert.ok(d.mastery(tree, gp, 'white', right, 0).fill > 0); // shared moves count without `own`
  assert.equal(d.mastery(tree, gp, 'white', right, 0, own.get(d.keyOf(gp))).fill, 0);
  assert.ok(d.mastery(tree, tk, 'white', right, 0, own.get(d.keyOf(tk))).fill > 0.3);
});

test('weak positions', () => {
  const miss = (e) => d.grade(e, false, 0);
  const progress = {
    '': d.grade(d.grade(undefined, true, 0), true, d.INTERVALS[1]), // white, learned
    'e4': miss(miss(undefined)), // black, missed twice
    'e4 e5': d.grade(miss(undefined), true, 0), // white, missed once, now box 1
  };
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
    'Vienna Gambit, with Max Lange Defense': 'white', 'Marienbad System': 'black', 'Creepy Crawly Formation': 'white',
  };
  for (const [name, side] of Object.entries(expect)) assert.equal(sides.get(name), side, name);
});

test('variations that ask the same moves of you are merged', () => {
  const t = buildTree(parseTsv(`eco\tname\tpgn
A10\tEnglish\t1. c4
A10\tEnglish: Anglo-Lithuanian\t1. c4 Nc6
A10\tEnglish: Jaenisch\t1. c4 b5
A20\tEnglish: King's English\t1. c4 e5 2. Nc3
A20\tEnglish: Two Replies A\t1. c4 e5 2. Nc3 Nf6
A20\tEnglish: Two Replies B\t1. c4 e5 2. Nc3 Nc6`));
  // As White, 1.c4 alone is asked by every variation, and the last two differ only in Black's final reply.
  assert.deepEqual(d.variationsIn(t, [], 'white').map((v) => v.name), ['English: Two Replies A']);
  // As Black, each reply to 1.c4 is a different move to learn, so all stay.
  assert.deepEqual(d.variationsIn(t, ['c4'], 'black').map((v) => v.name),
    ['English: Two Replies A', 'English: Two Replies B', 'English: Anglo-Lithuanian', 'English: Jaenisch']); // main line first
});

test('your own alternatives can be left out', () => {
  const t = buildTree(parseTsv(`eco\tname\tpgn
C40\tKing's Knight\t1. e4 e5 2. Nf3
C60\tRuy Lopez\t1. e4 e5 2. Nf3 Nc6 3. Bb5
C68\tRuy Lopez: Morphy\t1. e4 e5 2. Nf3 Nc6 3. Bb5 a6
C50\tItalian\t1. e4 e5 2. Nf3 Nc6 3. Bc4`));
  const knight = ['e4', 'e5', 'Nf3'];
  assert.equal(d.mainMove(d.nodeAt(t, [...knight, 'Nc6'])), 'Bb5'); // two named variations behind it
  assert.deepEqual(d.variationsIn(t, knight, 'white').map((v) => v.name), ['Ruy Lopez: Morphy', 'Italian']); // main line first
  assert.deepEqual(d.variationsIn(t, knight, 'white', false).map((v) => v.name), ['Ruy Lopez: Morphy']);
  // As Black, the Italian asks only 1...e5 2...Nc6, which the Morphy also asks (and more): White's 3.Bc4 is the opponent's.
  assert.deepEqual(d.variationsIn(t, knight, 'black', false).map((v) => v.name), ['Ruy Lopez: Morphy']);
  assert.deepEqual(d.namedTree(t, knight, 'white', false).kids.map((k) => k.name), ['Ruy Lopez']);
  // The panel: only drilled variations, a name with one variation below it collapsed into that variation.
  assert.deepEqual(d.variationTree(t, [], 'white').kids.map((k) => [k.name, k.kids.map((c) => c.name)]),
    [["King's Knight", ['Ruy Lopez: Morphy', 'Italian']]]);
  assert.deepEqual(d.variationTree(t, [], 'white', false).kids.map((k) => [k.name, k.kids.length]), [['Ruy Lopez: Morphy', 0]]);
});

test('play counts pick the main move and weight the opponent', () => {
  const t = buildTree(parseTsv(`eco\tname\tpgn
C60\tRuy Lopez\t1. e4 e5 2. Nf3 Nc6 3. Bb5
C68\tRuy Lopez: Morphy\t1. e4 e5 2. Nf3 Nc6 3. Bb5 a6
C50\tItalian\t1. e4 e5 2. Nf3 Nc6 3. Bc4`));
  const at = ['e4', 'e5', 'Nf3', 'Nc6'];
  assert.equal(d.mainMove(d.nodeAt(t, at)), 'Bb5'); // without stats: most named variations
  d.addStats(t, { 'e4 e5 Nf3 Nc6': { Bb5: [100, 52], Bc4: [300, 51] } });
  assert.equal(d.nodeAt(t, [...at, 'Bc4']).g, 300);
  assert.equal(d.mainMove(d.nodeAt(t, at)), 'Bc4'); // with stats: most played
  assert.deepEqual(d.bookMoves(d.nodeAt(t, at), at, 'black'), ['Bc4', 'Bb5']);
  // Weighted (no due positions either way as White): Bb5 holds the first 101 of 402, Bc4 the rest.
  assert.equal(d.pickOpponentMove(d.nodeAt(t, at), at, 'white', {}, 0, () => 0.7), 'Bc4');
  assert.equal(d.pickOpponentMove(d.nodeAt(t, at), at, 'white', {}, 0, () => 0.1), 'Bb5');
});

test('variations you meet most come first, and each extra move of yours divides the count by 1.5', () => {
  const t = buildTree(parseTsv(`eco\tname\tpgn
C50\tLong\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4
C60\tShort\t1. e4 e5 2. Nf3 Nc6 3. Bb5`));
  const names = () => d.variationsIn(t, [], 'white').map((v) => v.name);
  assert.deepEqual(names(), ['Long', 'Short']); // without stats: book order
  // Long asks 5 moves of White, Short 3: Long needs over 2.25x the games to stay first.
  d.addStats(t, { 'e4 e5 Nf3 Nc6': { Bc4: [1000, 50], Bb5: [500, 50] }, 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6': { d4: [1000, 50] } });
  assert.deepEqual(names(), ['Short', 'Long']);
  assert.deepEqual(d.drillOrder(t, [], 'white').map((v) => v.name), ['Short', 'Long']); // the panel's order matches
});

test('due review collects due positions across openings, without repeating shared moves', () => {
  const t = buildTree(parseTsv(`eco\tname\tpgn
C50\tItalian Game\t1. e4 e5 2. Nf3 Nc6 3. Bc4
C50\tItalian Game: Giuoco Piano\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3
C50\tItalian Game: Two Knights Defense\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6
D10\tSlav Defense\t1. d4 d5 2. c4 c6`));
  const groups = d.groupOpenings(d.listOpenings(t));
  const ok = d.grade(undefined, true, 0);
  const later = ok.due + 1000;
  const progress = Object.fromEntries(['', 'e4 e5', 'e4 e5 Nf3 Nc6', 'e4 e5 Nf3 Nc6 Bc4 Bc5'].map((k) => [k, ok]));
  const r = d.dueReview(t, groups, progress, later);
  assert.equal(r.due, 4);
  assert.equal(r.openings, 1);
  assert.deepEqual(r.items.map((i) => [i.opening.name, i.side, i.pick.name, i.due.length]),
    [['Italian Game', 'white', 'Italian Game: Giuoco Piano', 4]]);
  // the line already played wins over one with new moves, and over one that leaves it with another move of yours
  const played = { 'e4 e5 Nf3 Nc6': ok, 'e4 e5 Nf3 Nc6 Bc4 Nf6': d.seenWithHint(undefined, 0) };
  const t2 = buildTree(parseTsv(`eco\tname\tpgn
C50\tItalian Game\t1. e4 e5 2. Nf3 Nc6 3. Bc4
C50\tItalian Game: Giuoco Piano\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3
C50\tItalian Game: Two Knights Defense\t1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5
C44\tPachman Gambit\t1. e4 e5 2. Nf3 Nc6 3. b4`));
  assert.deepEqual(d.dueReview(t2, d.groupOpenings(d.listOpenings(t2)), played, later).items.map((i) => i.pick.name),
    ['Italian Game: Two Knights Defense']);
  // nothing due yet before the wait is up
  assert.deepEqual(d.dueReview(t, groups, progress, ok.due - 1), { items: [], due: 0, openings: 0 });
  // hinted, future and missed entries don't count as due reviews
  const hinted = d.seenWithHint(undefined, 0);
  const future = d.grade(undefined, true, later);
  const missed = d.grade(d.grade(undefined, true, 0), false, later);
  assert.equal(d.dueReview(t, groups, { 'e4 e5': hinted, e4: future, '': missed }, later).due, 0);
  // the same opening practiced as Black is reviewed as Black
  const black = d.dueReview(t, groups, { d4: ok, 'd4 d5 c4': ok }, later);
  assert.equal(black.due, 2);
  assert.deepEqual(black.items.map((i) => [i.opening.name, i.side, i.pick.name, i.due.length]),
    [['Slav Defense', 'black', 'Slav Defense', 2]]);
});
