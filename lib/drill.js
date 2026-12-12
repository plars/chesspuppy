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
  return { box, due: now + INTERVALS[box] };
}
