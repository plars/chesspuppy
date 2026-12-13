// Pure drill logic: tree navigation, opponent move choice, spaced repetition. No DOM.

const DAY = 864e5;
export const INTERVALS = [0, 1, 3, 7, 21, 60].map((d) => d * DAY); // Leitner box -> wait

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
export function recommendedSides(openings) {
  const shortest = new Map();
  for (const o of openings) {
    const f = familyOf(o.name);
    if (!shortest.has(f) || o.path.length < shortest.get(f).length) shortest.set(f, o.path);
  }
  const sides = new Map();
  for (const [f, path] of shortest) {
    sides.set(f, /\b(Defen[cs]e|Countergambit|Declined|Accepted)\b/.test(f) ? 'black'
      : /\b(Attack|Opening|Game|System)\b/.test(f) ? 'white'
      : path.length % 2 ? 'white' : 'black');
  }
  return sides;
}

/**
 * Picker group: the family without its sub-name or gambit reply, so "Polish Opening, with d5"
 * joins "Polish Opening" and "Blackmar-Diemer Gambit Declined" joins "Blackmar-Diemer Gambit".
 */
export const groupOf = (name) => familyOf(name).split(',')[0].trim().replace(/ (Accepted|Declined)$/, '');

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

/** Distinct lines (end-of-book leaves) in this subtree; 1 means "Next line" would just replay it. */
export function countLines(node) {
  if (!node?.c) return node ? 1 : 0;
  return Object.values(node.c).reduce((sum, kid) => sum + countLines(kid), 0);
}

/**
 * Record a finished line in `log` (Map: variation name -> Set of line keys) and say how it relates
 * to earlier ones: 'new' variation, another 'branch' of one already played, or a 'repeat'.
 */
export function recordLine(log, name, key) {
  const seen = log.get(name) ?? new Set();
  const kind = !seen.size ? 'new' : seen.has(key) ? 'repeat' : 'branch';
  log.set(name, seen.add(key));
  return { kind, branches: seen.size };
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

/** Opponent reply: a random book move, preferring branches that still have due positions for the user. */
export function pickOpponentMove(node, path, side, progress, now, rand = Math.random) {
  const moves = Object.keys(node.c ?? {});
  if (!moves.length) return null;
  const withDue = moves.filter((san) =>
    countPositions(node.c[san], [...path, san], side, progress, now).due > 0);
  const pool = withDue.length ? withDue : moves;
  return pool[Math.floor(rand() * pool.length)];
}

/** New progress entry after answering a position: right moves up a box, wrong resets to box 0. */
export function grade(entry, correct, now) {
  const box = correct ? Math.min((entry?.box ?? 0) + 1, INTERVALS.length - 1) : 0;
  return { box, due: now + INTERVALS[box], misses: (entry?.misses ?? 0) + (correct ? 0 : 1), t: now }; // t: for sync merges
}

export const pathOf = (key) => (key ? key.split(' ') : []);

/** "1. e4 e5 2. Nf3"; with `from`, only the moves from that ply on, e.g. "3... Nf6 4. Ng5". */
export const formatLine = (path, from = 0) =>
  path.slice(from).map((san, j) => {
    const i = from + j, n = Math.floor(i / 2) + 1;
    return i % 2 === 0 ? `${n}. ${san}` : j === 0 ? `${n}... ${san}` : san;
  }).join(' ');

/** Named openings under `path`, nested under their nearest named ancestor: { name, eco, path, kids }. */
export function namedTree(tree, path) {
  const node = nodeAt(tree, path);
  const root = { name: node.n ?? '', eco: node.e ?? '', path, kids: [] };
  const walk = (n, p, parent) => {
    for (const [san, kid] of Object.entries(n.c ?? {})) {
      const kp = [...p, san];
      let next = parent;
      if (kid.n) parent.kids.push(next = { name: kid.n, eco: kid.e, path: kp, kids: [] });
      walk(kid, kp, next);
    }
  };
  walk(node, path, root);
  return root;
}

/** Summary per side: positions seen, learned (box >= 2, i.e. right twice in a row), missed at least once. */
export function summary(progress) {
  const out = { white: { seen: 0, learned: 0, missed: 0 }, black: { seen: 0, learned: 0, missed: 0 } };
  for (const [key, e] of Object.entries(progress)) {
    const s = out[sideToMove(pathOf(key))];
    s.seen++;
    if (e.box >= 2) s.learned++;
    if (e.misses) s.missed++;
  }
  return out;
}

/** Missed positions, most misses first, then lowest box. */
export function weakPositions(progress, limit = 20) {
  return Object.entries(progress)
    .filter(([, e]) => e.misses)
    .sort(([, a], [, b]) => b.misses - a.misses || a.box - b.box)
    .slice(0, limit)
    .map(([key, e]) => ({ path: pathOf(key), ...e }));
}
