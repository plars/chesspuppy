// Pure move-sequence search for the picker: "1.e4 c5 2.Nf3" -> the openings after those moves.

// A single SAN token (ignoring check/mate marks and annotations): piece or pawn move, capture, promotion, castling.
const SAN = /^(?:[KQRBN][a-h1-8]?x?[a-h][1-8]|[a-h](?:x[a-h])?[1-8](?:=[QRBN])?|[a-h][1-8]|[O0]-[O0](?:-[O0])?)$/i;

// The start of a move still being typed after complete ones: "2", "2.", "N", "Nf", "ex", "O-".
const PARTIAL = /^(?:\d+|[KQRBN]?[a-h]?[1-8]?x?[a-h]?|[O0]-?(?:[O0]-)?)$/i;

const clean = (san) => san.replace(/[+#!?]+$/g, '').replace(/0/g, 'O');

/**
 * Parse typed moves into SAN tokens without marks, or null when `text` isn't a move sequence (so it's an
 * opening name or ECO code). Accepts move numbers ("1.", "1...", "1.e4"), case-insensitive moves,
 * check/annotation marks, and 0-0 castling. An unfinished last move is left out, so results stay while typing.
 */
export function parseMoves(text) {
  const tokens = [];
  const parts = text.trim().replace(/…/g, '...').split(/\s+/);
  for (let [i, part] of parts.entries()) {
    part = part.replace(/^\d+\.+/, '');
    if (!part) continue; // a standalone move number like "1."
    part = clean(part);
    if (!SAN.test(part)) {
      if (tokens.length && i === parts.length - 1 && PARTIAL.test(part)) break;
      return null;
    }
    tokens.push(part);
  }
  return tokens.length ? tokens : null;
}

/** Walk from the start of the book along `tokens`; null when the line isn't in the tree. */
export function walkMoves(tree, tokens) {
  let node = tree;
  const path = [];
  for (const tok of tokens) {
    // As typed first: "bxc3" is a pawn move and "Bxc3" a bishop's. Then in any case, for "nf3" or "E4".
    const sans = Object.keys(node?.c ?? {});
    const san = sans.find((s) => clean(s) === tok) ?? sans.find((s) => clean(s).toLowerCase() === tok.toLowerCase());
    if (!san) return null;
    path.push(san);
    node = node.c[san];
  }
  return { path, node };
}

/** The deepest named opening at or before the end of `path`: { name, eco, path } or null. */
export function namedAlong(tree, path) {
  let node = tree, named = null;
  for (let i = 0; i < path.length; i++) {
    node = node?.c?.[path[i]];
    if (node?.n) named = { name: node.n, eco: node.e, path: path.slice(0, i + 1) };
  }
  return named;
}

/**
 * Search the book by moves from the start: { path, node, named, below }.
 * `named` is the deepest named opening reached (or the last one on the way, when the line goes deeper);
 * `below` are named openings from `openings` (see listOpenings) whose lines extend `path`. Null when
 * the move sequence isn't a line in the book. `tokens` come from parseMoves.
 */
export function searchByMoves(tree, openings, tokens) {
  const found = walkMoves(tree, tokens);
  if (!found) return null;
  const { path, node } = found;
  const prefix = path.join(' ');
  const byName = new Map(); // one line per name, the shortest (as groupOpenings does)
  for (const o of openings) {
    if (o.path.length <= path.length || !o.path.join(' ').startsWith(`${prefix} `)) continue;
    if (!byName.has(o.name) || o.path.length < byName.get(o.name).path.length) byName.set(o.name, o);
  }
  return { path, node, named: namedAlong(tree, path), below: [...byName.values()] };
}
