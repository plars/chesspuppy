# chesspuppy — Spec (v1)

A chess opening trainer.

## Goal

Drill well-known chess openings from either side, including the "what if" deviations:
the opponent does not always follow the main line, and you must know the book reply.

## Stack

- Plain HTML + vanilla JS (ES modules). No build step, no bundler.
- `vendor/`: chess.js (rules, PGN), chessground (board UI, GPL-3, so the app is GPL-3 if distributed).
- Progress in `localStorage`, with JSON export/import.
- Run locally: `python3 -m http.server` → http://localhost:8000
- Tests: `node --test` (built-in runner, no deps).
- Hosting: any static host (GitHub Pages, Cloudflare Pages, Netlify).
- Responsive: board fills width on phones; tap and drag both work.

## Data

- Source: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings), CC0.
  ~3,500 named lines (ECO, name, PGN) in `a.tsv` … `e.tsv`.
- `scripts/build-tree.mjs` merges all lines into one move tree → `data/tree.json`.
  Each node: the SAN move, an opening name if that position is named, and child moves.
- Run once (or when upstream updates); the output is committed and shipped.

## Features (v1)

1. **Pick**: search/browse openings by name or ECO. Side defaults to **Recommended** (from the
   opening's name, e.g. "Defense" → Black, "Opening"/"Game"/"Attack"/"System" → White; otherwise
   whoever plays the line's last move); White or Black overrides it.
2. **Drill**: the app plays the opponent's moves, choosing a random book branch, so deviations
   come up. On your turn any book move is correct; the app then shows the other book moves.
   A wrong move shows the book moves and you retry. The drill ends when the tree runs out.
   Hints: a "Show hints" setting draws the book moves before you move; with it off, a "Hint"
   button shows them once. Hinted answers don't count toward review, so the position stays due.
   Book moves are labeled with the variation each leads to, e.g. "Ng5 (Knight Attack)".
   **Variations panel**: the named lines still reachable from the current position; clicking one
   drills only that line.
3. **Spaced repetition**: track per position (Leitner boxes); missed positions come back sooner.
4. **Progress**: which openings/positions are due or weak.

## Out of scope (v1)

Accounts, sync, engine analysis, live API calls.

## Later

- Master-game stats from the Lichess opening explorer (needs a token since 2025), fetched once
  by a script and saved to JSON: weight opponent replies by frequency, mark the main move,
  extend lines deeper.

## Known limits

- The tree knows named moves, not good moves: dubious gambits are included.
- Lines are ~4–15 moves deep.
- Multiple book moves on your turn have no "main" marker until the stats are added.
