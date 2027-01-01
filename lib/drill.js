// Pure drill logic: tree navigation, opponent move choice, spaced repetition. No DOM.

const DAY = 864e5;
export const INTERVALS = [0, 1, 3, 7, 21, 60].map((d) => d * DAY); // old Leitner box -> wait, for converting saves

// shortcut: positions are keyed by move order, so transpositions count as separate positions; key by FEN if that matters.
export const keyOf = (path) => path.join(' ');

export const sideToMove = (path) => (path.length % 2 ? 'black' : 'white');

export function nodeAt(tree, path) {
  let node = tree;
  for (const san of path) node = node?.c?.[san];
  return node;
}

/** Name of the deepest named node along the path. */
export function nameAt(tree, path) {
  let node = tree, name = '', eco = '';
  for (const san of path) {
    node = node?.c?.[san];
    if (node?.n) ({ n: name, e: eco } = node);
  }
  return { name, eco };
}

/** Every named opening as { name, eco, path }, in tree order. */
export function listOpenings(tree) {
  const out = [];
  const walk = (node, path) => {
    if (node.n) out.push({ name: node.n, eco: node.e, path });
    for (const [san, kid] of Object.entries(node.c ?? {})) walk(kid, [...path, san]);
  };
  walk(tree, []);
  return out;
}

export const familyOf = (name) => name.split(':')[0];

/**
 * Recommended side per opening family: name keywords first, else whoever plays the last move
 * of the family's shortest line (e.g. King's Gambit 1.e4 e5 2.f4 -> white). Variations inherit.
 * shortcut: heuristic; misses lines like Sicilian Alapin (a White choice) -- users can override.
 */
// Families the name rules below get wrong, checked by hand against all 126 picker families.
const SIDE_FIXES = {
  'Vienna Gambit, with Max Lange Defense': 'white', // White's gambit; "Defense" is Black's 2…Nc6
  'Marienbad System': 'black', // Black's …b6, …Bb7, …c5 setup
  'Creepy Crawly Formation': 'white', // White's h3/a3 setup; the line ends on Black's move
};

export function recommendedSides(openings) {
  const shortest = new Map();
  for (const o of openings) {
    const f = familyOf(o.name);
    if (!shortest.has(f) || o.path.length < shortest.get(f).length) shortest.set(f, o.path);
  }
  const sides = new Map();
  for (const [f, path] of shortest) {
    sides.set(f, SIDE_FIXES[f] ?? (/\b(Defen[cs]e|Countergambit|Declined|Accepted)\b/.test(f) ? 'black'
      : /\b(Attack|Opening|Game|System)\b/.test(f) ? 'white'
      : path.length % 2 ? 'white' : 'black'));
  }
  return sides;
}

/**
 * Picker group: the family without its sub-name or gambit reply, so "Polish Opening, with d5"
 * joins "Polish Opening" and "Blackmar-Diemer Gambit Declined" joins "Blackmar-Diemer Gambit".
 */
export const groupOf = (name) => familyOf(name).split(',')[0].trim().replace(/ (Accepted|Declined)$/, '');

/** Groups named at any position along `paths`: whose note files a drill over these lines needs. */
export function groupsAlong(tree, paths) {
  const out = new Set();
  for (const p of paths) {
    let node = tree;
    for (const m of p) {
      node = node.c?.[m];
      if (!node) break;
      if (node.n) out.add(groupOf(node.n));
    }
  }
  return out;
}

/** ECO volumes, the standard way to sort openings into five sections. */
export const ECO_SECTIONS = {
  A: 'Flank openings', B: 'Semi-open games', C: 'Open games and French', D: 'Closed games', E: 'Indian defenses',
};

/**
 * Openings grouped for the picker: [{ name, root, variations }], by ECO section, biggest first.
 * root: the group's shortest line (what "practice this family" drills).
 * variations: the other members, one per name (shortest line wins), in tree order.
 */
export function groupOpenings(openings) {
  const groups = new Map();
  for (const o of openings) {
    const key = groupOf(o.name);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  }
  return [...groups].map(([name, members]) => {
    const root = members.reduce((a, b) => (b.path.length < a.path.length ? b : a));
    const byName = new Map();
    for (const o of members) {
      if (o === root || o.name === root.name) continue;
      if (!byName.has(o.name) || o.path.length < byName.get(o.name).path.length) byName.set(o.name, o);
    }
    return { name, root, variations: [...byName.values()] };
  }).sort((a, b) => a.root.eco[0].localeCompare(b.root.eco[0])
    || b.variations.length - a.variations.length || a.name.localeCompare(b.name));
}

/** The shallowest named opening at or below `node` (breadth-first), or null. */
export function nearestName(node) {
  for (let level = [node]; level.length; level = level.flatMap((n) => Object.values(n.c ?? {}))) {
    const hit = level.find((n) => n.n);
    if (hit) return { name: hit.n, eco: hit.e };
  }
  return null;
}

/**
 * `name` shortened relative to `context` (the opening you're in):
 * same line -> just the extension, same family -> drop the family, else the full name.
 */
export function shortName(name, context) {
  if (context && name.startsWith(`${context}, `)) return name.slice(context.length + 2);
  const fam = familyOf(name);
  if (context && fam === familyOf(context) && name !== fam) return name.slice(fam.length + 2);
  return name;
}

/**
 * Keys of the positions where `side` moves in a variation: the answers it asks for. If it ends on
 * the opponent's move and the book has a reply, answering that move is part of it too.
 */
export function yourPositions(tree, path, side) {
  const out = [];
  const last = nodeAt(tree, path)?.c ? path.length : path.length - 1;
  for (let i = 0; i <= last; i++) if (sideToMove(path.slice(0, i)) === side) out.push(keyOf(path.slice(0, i)));
  return out;
}

/**
 * Where the user stands on a variation: 'new' (none of its moves answered), 'learning' (some not yet
 * answered correctly without a hint), 'review' (all learned, some due again) or 'learned'.
 * `todo` counts the moves that still need practice.
 */
export function variationState(tree, path, side, progress, now, own = null) {
  const es = yourPositions(tree, path, side).map((k) => progress[k]);
  const known = es.filter((e) => e?.box >= 1).length;
  const due = es.filter((e) => e?.box >= 1 && e.due <= now).length;
  // Started is per variation: with `own` (see ownPositions), moves shared with other variations don't count.
  const started = own ? own.some((k) => progress[k]) || es.every(Boolean) : es.some(Boolean);
  const state = !started ? 'new' : known < es.length ? 'learning' : due ? 'review' : 'learned';
  // state drives what to drill next. Shown to the player: learned = every move done at least once (hints
  // allowed), practiced = every move answered right without a hint.
  return {
    state, total: es.length, todo: es.length - known + due,
    learned: es.every(Boolean), practiced: es.every((e) => e?.box >= 1),
  };
}

const namedCount = new WeakMap();
/** Named positions in this subtree, counting itself (cached: the tree never changes). */
function countNamed(node) {
  if (!namedCount.has(node)) {
    namedCount.set(node, (node.n ? 1 : 0) + Object.values(node.c ?? {}).reduce((sum, kid) => sum + countNamed(kid), 0));
  }
  return namedCount.get(node);
}

/**
 * Adds how often each book move is played (data/stats.json, see scripts/fetch-stats.mjs) to the tree: on each
 * child node, `g` = games and `w` = White's score in percent. Positions without stats are left as they are.
 */
export function addStats(tree, stats) {
  const walk = (node, key) => {
    for (const [san, kid] of Object.entries(node.c ?? {})) {
      const row = stats[key]?.[san];
      if (row) [kid.g, kid.w] = row;
      walk(kid, key ? `${key} ${san}` : san);
    }
  };
  walk(tree, '');
}

/** Book moves first to last: most played (with stats), then most named variations behind them, then tree order. */
const byMain = (node) => (a, b) => (node.c[b].g ?? -1) - (node.c[a].g ?? -1) || countNamed(node.c[b]) - countNamed(node.c[a]);

/** The main move here: the most played book move, or without stats the one with the most named variations behind it. */
export function mainMove(node) {
  return Object.keys(node.c ?? {}).sort(byMain(node))[0] ?? null;
}

/**
 * Book moves to follow from `p`, main ones first (most named variations behind them): all of them, or only the
 * main move on `side`'s turn unless `mine`.
 */
export function bookMoves(node, p, side, mine = true) {
  if (sideToMove(p) === side && Object.values(node.c ?? {}).some((k) => k.bad)) {
    node = { c: Object.fromEntries(Object.entries(node.c).filter(([, k]) => !k.bad)) }; // a trick's blunder is never yours to play
  }
  if (!mine && sideToMove(p) === side) return [mainMove(node)].filter(Boolean);
  return Object.keys(node.c ?? {}).sort(byMain(node));
}

/**
 * A trick opening (data/tricks.json) as its own small tree, shaped like the book tree: each line's last node is
 * named after the line, and a move written with "??" is marked `bad`: the opponent may play it, you never do.
 * A note from the trick's `notes` (keyed by the moves up to and including the move) is kept as `x` on that move.
 */
export function trickTree(trick) {
  const root = { n: trick.name, e: '', c: {} };
  for (const line of trick.lines) {
    let node = root;
    for (const m of line.moves.split(' ')) {
      const san = m.replace(/\?\?$/, '');
      node = node.c[san] ??= {};
      if (san !== m) node.bad = true;
      node.c ??= {};
    }
    node.n = line.name;
    node.e = '';
  }
  for (const [moves, note] of Object.entries(trick.notes ?? {})) {
    const node = nodeAt(root, moves.split(' '));
    if (node) node.x = note;
  }
  const prune = (n) => { if (!Object.keys(n.c).length) delete n.c; else Object.values(n.c).forEach(prune); };
  prune(root);
  return root;
}

/**
 * Named variations from `path` on that ask `side` for at least one move, main line first.
 * A variation whose moves all lie inside a longer listed one is left out: drilling that one covers it.
 * With `mine` false, only `side`'s main move is followed (see bookMoves), dropping variations
 * named after the user's own alternatives.
 */
/**
 * What a variation asks of you: its moves up to your last one in it, or the whole path when the book has your
 * reply after it (`reply`). Opponent moves after your last move don't change what you have to learn.
 */
function yourPart(tree, path, side) {
  if (sideToMove(path) === side && nodeAt(tree, path)?.c) return { need: keyOf(path), reply: true };
  let i = path.length - 1;
  while (i >= 0 && sideToMove(path.slice(0, i)) !== side) i--;
  return { need: keyOf(path.slice(0, i + 1)), reply: false };
}

/**
 * Named variations to drill below `path`, the ones you'll meet most first: by games reaching the variation's last
 * position (play counts from addStats), divided by 1.5 per move it asks of you, so short common lines come before long ones and rare gambits come last.
 * Without play counts: book order (the main line first, then the lines that leave it latest). A variation is left
 * out when another one asks all of the same moves of you and more, or exactly the same moves (the first in book
 * order is kept): from the learner's side they're the same drill, differing only in the opponent's last reply.
 */
export function variationsIn(tree, path, side, mine = true) {
  const out = [];
  const walk = (n, p) => { // returns whether anything below was listed
    let below = false;
    for (const san of bookMoves(n, p, side, mine)) below = walk(n.c[san], [...p, san]) || below;
    if (below || !n.n || !yourPositions(tree, p, side).length) return below;
    out.push({ name: n.n, eco: n.e, path: p });
    return true;
  };
  const node = nodeAt(tree, path);
  if (node) walk(node, path);
  const parts = out.map((v) => yourPart(tree, v.path, side));
  const covers = (w, v, j, i) => (w.need === v.need || w.need.startsWith(`${v.need} `))
    && (w.need.length > v.need.length || (w.reply && !v.reply) || (w.reply === v.reply && j < i));
  return out.filter((_, i) => !parts.some((w, j) => j !== i && covers(w, parts[i], j, i)))
    .map((v) => [v, (nodeAt(tree, v.path).g ?? 0) / 1.5 ** yourPositions(tree, v.path, side).length])
    .sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

/** Per variation of `vars` (by path key), your positions none of the others has: playing one starts it. */
export function ownPositions(tree, vars, side) {
  const lists = vars.map((v) => yourPositions(tree, v.path, side));
  const count = new Map();
  for (const l of lists) for (const k of l) count.set(k, (count.get(k) ?? 0) + 1);
  return new Map(vars.map((v, i) => [keyOf(v.path), lists[i].filter((k) => count.get(k) === 1)]));
}

/** How many of `vars` are learned and how many need review. */
export function tally(tree, vars, side, progress, now) {
  const t = { learned: 0, practiced: 0, review: 0 };
  for (const v of vars) {
    const s = variationState(tree, v.path, side, progress, now);
    if (s.learned) t.learned++;
    if (s.practiced) t.practiced++;
    if (s.state === 'review') t.review++;
  }
  return t;
}

const PRIORITY = { learning: 0, review: 1, new: 2 };
/**
 * The variation to drill next: half-learned first, then due reviews, then new; all learned -> any. `own`: see
 * ownPositions, from the whole list when `vars` is part of it.
 */
export function pickTarget(tree, vars, side, progress, now, rand = Math.random, own = ownPositions(tree, vars, side)) {
  let best = null, rank = 3;
  for (const v of vars) {
    const r = PRIORITY[variationState(tree, v.path, side, progress, now, own.get(keyOf(v.path))).state] ?? 3;
    if (r < rank) [best, rank] = [v, r];
  }
  return best ?? vars[Math.floor(rand() * vars.length)] ?? null;
}

/** A position is due for review when it was answered right (not with a hint) and its wait is up. */
const isReviewDue = (e, now) => !!e && !e.hint && e.box >= 1 && e.due <= now;

const groupVars = new WeakMap(); // tree -> group -> Map('side|mine', variations), cached: the tree never changes
function variationsOfGroup(tree, g, side, mine) {
  let byGroup = groupVars.get(tree);
  if (!byGroup) groupVars.set(tree, (byGroup = new WeakMap()));
  let bySide = byGroup.get(g);
  if (!bySide) byGroup.set(g, (bySide = new Map()));
  const k = `${side}|${mine}`;
  if (!bySide.has(k)) bySide.set(k, variationsIn(tree, g.root.path, side, mine));
  return bySide.get(k);
}

/**
 * Due reviews across the openings in `groups` (see groupOpenings), as { items, due, openings }.
 * `items` covers every due position: [{ opening, side, pick: { name, eco, path }, due }], the lines you have played
 * furthest first. A move shared by many variations or openings is covered by the first variation picked for it, so it
 * isn't asked again in the same review; an item's `due` is the positions it covers. `due` is how many positions are due and `openings` how many openings they
 * span. Only positions in the book count (trick openings keep their own progress keys). With `mine` false, only
 * main moves are considered (see variationsIn).
 */
export function dueReview(tree, groups, progress, now, mine = true) {
  const dueSet = new Set(Object.keys(progress).filter((k) => isReviewDue(progress[k], now) && nodeAt(tree, pathOf(k))));
  if (!dueSet.size) return { items: [], due: 0, openings: 0 };

  const candidates = [];
  for (const g of groups) {
    for (const side of ['white', 'black']) {
      for (const v of variationsOfGroup(tree, g, side, mine)) {
        const keys = yourPositions(tree, v.path, side);
        const dueKeys = keys.filter((k) => dueSet.has(k));
        if (!dueKeys.length) continue;
        const seenKeys = keys.filter((k) => progress[k]);
        const next = nodeAt(tree, v.path.slice(0, pathOf(seenKeys.at(-1)).length + 1)); // your move at the furthest one
        candidates.push({ opening: g, side, pick: v, dueKeys, seen: seenKeys.length, unseen: keys.length - seenKeys.length,
          own: groupOf(v.name) === g.name ? 1 : 0, games: next.g ?? 0 });
      }
    }
  }

  // Lines played furthest first: progress doesn't say which move was practiced at a position, but having played on
  // after it does, so a review asks for the move you learned and not a stranger's gambit. Where
  // the lines played end, the most played move there, then the fewest new moves and the line's own opening.
  const remaining = new Set(candidates.flatMap((c) => c.dueKeys));
  const due = remaining.size;
  const items = [];
  const order = candidates.sort((a, b) => b.seen - a.seen || b.games - a.games || a.unseen - b.unseen || b.own - a.own);
  for (const c of order) {
    const hit = c.dueKeys.filter((k) => remaining.has(k));
    if (!hit.length) continue;
    for (const k of hit) remaining.delete(k);
    items.push({ opening: c.opening, side: c.side, pick: { name: c.pick.name, eco: c.pick.eco, path: c.pick.path }, due: hit });
  }
  return { items, due, openings: new Set(items.map((i) => i.opening.name)).size };
}

/**
 * With probability `chance`, a book reply other than the `planned` one (preferring branches with
 * moves to practice), or null to play as planned.
 */
export function deviationMove(node, path, planned, side, progress, now, chance, rand = Math.random) {
  const others = Object.keys(node.c ?? {}).filter((san) => san !== planned);
  if (!others.length || rand() >= chance) return null;
  const pool = { c: Object.fromEntries(others.map((san) => [san, node.c[san]])) };
  return pickOpponentMove(pool, path, side, progress, now, rand);
}

const isDue = (entry, now) => !entry || entry.due <= now;

/** Positions in this subtree where it's `side` to move and a book move exists, and how many are due. */
export function countPositions(node, path, side, progress, now) {
  let total = 0, due = 0;
  const walk = (n, p) => {
    if (!n.c) return;
    if (sideToMove(p) === side) {
      total++;
      if (isDue(progress[keyOf(p)], now)) due++;
    }
    for (const [san, kid] of Object.entries(n.c)) walk(kid, [...p, san]);
  };
  walk(node, path);
  return { total, due };
}

/**
 * Opponent reply: a book move picked at random, weighted by how often it's played (evenly without stats),
 * preferring branches that still have due positions for the user.
 */
export function pickOpponentMove(node, path, side, progress, now, rand = Math.random) {
  const moves = Object.keys(node.c ?? {});
  if (!moves.length) return null;
  const withDue = moves.filter((san) =>
    countPositions(node.c[san], [...path, san], side, progress, now).due > 0);
  const pool = withDue.length ? withDue : moves;
  const weight = (san) => (node.c[san].g ?? 0) + 1; // +1: rarely played moves still come up now and then
  let r = rand() * pool.reduce((sum, san) => sum + weight(san), 0);
  return pool.find((san) => (r -= weight(san)) < 0) ?? pool.at(-1);
}

// Memory model: FSRS-5 with its published default weights (https://github.com/open-spaced-repetition/fsrs4anki),
// answers graded Good (right, no hint) or Again (miss). Per position: s = stability (days until recall odds drop
// to 90%, which is also the wait until it's due), d = difficulty (1-10). `box` is kept as a level derived from s,
// for the levels, older saves and the variation states.
const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11,
  0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const FACTOR = 19 / 81; // with decay -0.5: recall odds are 90% after s days
const clampD = (x) => Math.min(10, Math.max(1, x));
const initD = (g) => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);
/** Level thresholds: box 1 = right without a hint, then stability of 7, 21, 60 and 150 days. */
const BOX_DAYS = [7, 21, 60, 150];
const MAX_DAYS = 365;

/** { s, d } for an entry, converting older Leitner-only saves (box n waited INTERVALS[n]); null if never recalled. */
export function memory(e) {
  if (!e || e.hint) return null;
  if (e.s != null) return { s: e.s, d: e.d };
  return { s: e.box ? INTERVALS[e.box] / DAY : W[0], d: clampD(5 + (e.misses ?? 0) / 2) };
}

/** Odds (0-1) of recalling a position now: 1 right after an answer, 0.9 when due, lower when overdue. */
export function recall(e, now) {
  const m = memory(e);
  if (!m) return 0;
  const days = Math.max(0, now - (e.due - m.s * DAY)) / DAY; // the last answer was s days before due
  return (1 + FACTOR * days / m.s) ** -0.5;
}

/** How well a position is known, 0-1: memory strength on a log scale (full at 60 days), times recall odds now. */
export function fill(e, now) {
  const m = memory(e);
  return m ? Math.min(1, Math.log1p(m.s) / Math.log1p(60)) * recall(e, now) : 0;
}

/** New progress entry after answering a position: right strengthens memory most after a long gap, a miss weakens it. */
export function grade(entry, correct, now) {
  const m = memory(entry), r = recall(entry, now);
  const level = (s) => 1 + BOX_DAYS.filter((x) => s >= x).length;
  // Right before it's due is practice, not recall: memory stays as it is, so repeats in one sitting don't
  // promote it. Except right after a miss (box 0): getting it right again is FSRS-5's same-day review, which
  // wins back some stability (x e^(w17*w18), about 1.4), once per miss since it also clears the miss.
  if (correct && entry?.due > now) {
    if (entry.box || !m) return { ...entry, t: now };
    const s = Math.min(MAX_DAYS, m.s * Math.exp(W[17] * W[18]));
    return { ...entry, box: level(s), s, d: m.d, due: now + s * DAY, t: now };
  }
  let s, d;
  if (!m) [s, d] = [W[correct ? 2 : 0], initD(correct ? 3 : 1)];
  else {
    const g = correct ? 3 : 1;
    s = correct
      ? m.s * (1 + Math.exp(W[8]) * (11 - m.d) * m.s ** -W[9] * (Math.exp(W[10] * (1 - r)) - 1))
      : Math.min(m.s, W[11] * m.d ** -W[12] * ((m.s + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - r)));
    const d1 = m.d - W[6] * (g - 3) * (10 - m.d) / 9;
    d = clampD(W[7] * initD(4) + (1 - W[7]) * d1);
  }
  s = Math.min(s, MAX_DAYS);
  const box = correct ? level(s) : 0;
  return { box, s, d, due: now + s * DAY, misses: (entry?.misses ?? 0) + (correct ? 0 : 1), t: now }; // t: for sync merges
}

/**
 * A variation's mastery: the average fill of your moves in it (0-1), and `weak`, the key of the move you
 * missed last time you were asked (the lowest one if several), or null. With `own` (see ownPositions), only the
 * variation's own moves count, so practicing one line doesn't raise the others through the moves they share.
 */
export function mastery(tree, path, side, progress, now, own = null) {
  const keys = own?.length ? own : yourPositions(tree, path, side);
  if (!keys.length) return { fill: 0, weak: null };
  const fills = keys.map((k) => fill(progress[k], now));
  const missed = keys.map((k, i) => [k, fills[i]]).filter(([k]) => progress[k] && !progress[k].hint && progress[k].box === 0);
  return { fill: fills.reduce((a, b) => a + b, 0) / keys.length, weak: missed.sort((a, b) => a[1] - b[1])[0]?.[0] ?? null };
}

/** A move played with a hint: recorded as seen (level "Learned") if the position is new, otherwise unchanged. */
export const seenWithHint = (entry, now) => entry ?? { box: 0, due: now, misses: 0, t: now, hint: true };
export const pathOf = (key) => (key ? key.split(' ') : []);

/** "1. e4 e5 2. Nf3"; with `from`, only the moves from that ply on, e.g. "3... Nf6 4. Ng5". */
export const formatLine = (path, from = 0) =>
  path.slice(from).map((san, j) => {
    const i = from + j, n = Math.floor(i / 2) + 1;
    return i % 2 === 0 ? `${n}. ${san}` : j === 0 ? `${n}... ${san}` : san;
  }).join(' ');

/** Named openings under `path`, nested under their nearest named ancestor: { name, eco, path, kids }. */
export function namedTree(tree, path, side, mine = true) {
  const node = nodeAt(tree, path);
  const root = { name: node.n ?? '', eco: node.e ?? '', path, kids: [] };
  const walk = (n, p, parent) => {
    for (const san of bookMoves(n, p, side, mine)) {
      const kid = n.c[san];
      const kp = [...p, san];
      let next = parent;
      if (kid.n) parent.kids.push(next = { name: kid.n, eco: kid.e, path: kp, kids: [] });
      walk(kid, kp, next);
    }
  };
  walk(node, path, root);
  return root;
}

/**
 * The variations panel: namedTree cut down to the variations you drill (see variationsIn), grouped under a named
 * position only where two or more branch from it, one level deep. A chain of names with one variation below is
 * that variation.
 */
export function variationTree(tree, path, side, mine = true) {
  const listed = new Set(variationsIn(tree, path, side, mine).map((v) => keyOf(v.path)));
  // `from`: where the variation's own moves start (its nearest named position), shown after its name.
  const prune = (item, from) => {
    const kids = item.kids.flatMap((k) => prune(k, item.path.length));
    if (listed.has(keyOf(item.path))) return [{ ...item, kids: [], from }];
    if (kids.length === 1) return kids[0].kids.length ? [{ ...item, kids: kids[0].kids }] : kids; // keep the outer name
    return kids.length ? [{ ...item, kids }] : [];
  };
  const leaves = (item) => (item.kids.length ? item.kids.flatMap(leaves) : [item]);
  const root = namedTree(tree, path, side, mine);
  // Same order as variationsIn: a group goes where its first variation would.
  const rank = new Map([...listed].map((k, i) => [k, i]));
  const first = (item) => Math.min(...leaves(item).map((l) => rank.get(keyOf(l.path)) ?? Infinity));
  const byRank = (a, b) => first(a) - first(b);
  // One level of groups at most: deeper nesting is hard to read in a side column.
  const kids = root.kids.flatMap((k) => prune(k, path.length)).map((k) => ({ ...k, kids: k.kids.flatMap(leaves).sort(byRank) }));
  return { ...root, kids: kids.sort(byRank) };
}

/** The variations below `path` in the panel's order (see variationTree): what "Next variation" goes through. */
export function drillOrder(tree, path, side, mine = true) {
  const leaves = (item) => (item.kids.length ? item.kids.flatMap(leaves) : [item]);
  const listed = new Set(variationsIn(tree, path, side, mine).map((v) => keyOf(v.path)));
  return variationTree(tree, path, side, mine).kids.flatMap(leaves).filter((v) => listed.has(keyOf(v.path)));
}

/** Summary per side: positions seen, learned (box >= 2, i.e. right twice in a row), missed at least once. */
export function weakPositions(progress, limit = 20) {
  return Object.entries(progress)
    .filter(([, e]) => e.misses)
    .sort(([, a], [, b]) => b.misses - a.misses || a.box - b.box)
    .slice(0, limit)
    .map(([key, e]) => ({ path: pathOf(key), ...e }));
}
