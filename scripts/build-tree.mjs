// Merges data/raw/*.tsv (lichess-org/chess-openings) into one move tree: data/tree.json
// Node shape: { n?: name, e?: eco, c?: { [san]: node } }. The root has only c.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Chess } from '../vendor/chess.js';

export function parseTsv(text) {
  const [header, ...rows] = text.trim().split('\n');
  if (header !== 'eco\tname\tpgn') throw new Error(`unexpected header: ${header}`);
  return rows.map((row) => {
    const [eco, name, pgn] = row.split('\t');
    return { eco, name, pgn };
  });
}

export function buildTree(lines) {
  const root = {};
  for (const { eco, name, pgn } of lines) {
    const chess = new Chess();
    chess.loadPgn(pgn); // throws on an illegal move, so bad data fails the build
    let node = root;
    for (const { san } of chess.history({ verbose: true })) {
      node.c ??= {};
      node = node.c[san] ??= {};
    }
    // Several rows can name the same move sequence; keep the first (files are ECO-ordered).
    if (!node.n) Object.assign(node, { n: name, e: eco });
  }
  return root;
}

export function stats(root) {
  let nodes = 0, named = 0, leaves = 0, maxDepth = 0;
  const walk = (node, depth) => {
    const kids = Object.values(node.c ?? {});
    if (depth) nodes++;
    if (node.n) named++;
    if (depth && !kids.length) leaves++;
    maxDepth = Math.max(maxDepth, depth);
    for (const k of kids) walk(k, depth + 1);
  };
  walk(root, 0);
  return { nodes, named, leaves, maxDepthPlies: maxDepth };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = new URL('../data/', import.meta.url);
  const lines = ['a', 'b', 'c', 'd', 'e'].flatMap((f) =>
    parseTsv(readFileSync(new URL(`raw/${f}.tsv`, dir), 'utf8')));
  const tree = buildTree(lines);
  writeFileSync(new URL('tree.json', dir), JSON.stringify(tree));
  console.log({ lines: lines.length, ...stats(tree) });
}
