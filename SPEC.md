# ChessPuppy — Spec (v1)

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
  ~3,500 named variations (ECO, name, PGN) in `a.tsv` … `e.tsv`.
- `scripts/build-tree.mjs` merges all variations into one move tree → `data/tree.json`.
  Each node: the SAN move, an opening name if that position is named, and child moves.
- Run once (or when upstream updates); the output is committed and shipped.

## Features (v1)

1. **Pick**: search/browse openings by name or ECO. Side defaults to **Recommended** (from the
   opening's name, e.g. "Defense" → Black, "Opening"/"Game"/"Attack"/"System" → White; otherwise
   whoever plays the variation's last move); White or Black overrides it.
2. **Drill**: each run heads for one named **variation**, shown as "Drilling: …": half-learned
   ones first, then due reviews, then new ones, the main line first, then lines that leave it latest, without repeating one
   in a session until all have come up. The app plays the opponent's moves. If the variation ends
   on the opponent's move and the book has a reply, you answer it too. On your turn any book move
   is correct; another one switches to a variation it leads to. A wrong move (anything but the move being
   practiced, even one that's book in another line) counts as a miss: "Not quite! Try Nf3 instead.", and you retry. "Next variation" moves on; "Start over" replays the run.
   **Surprises** (setting, off by default): at each opponent move with other book replies, a 35%
   chance it plays one of those instead. A callout names both moves and the variation it now heads
   for, and asks what the move changed.
   Walkthrough: the first time through a variation (until every one of your positions in it has a progress
   entry), hints are on whatever the setting, with why each move is played (your
   moves only: those are what you learn). After that, reviews show no help unless "Show hints" is on, which gives
   the same move-and-reason hints as a refresher. After a right move made without help, the status gives its
   reasons. Explanations come from lib/explain.js, which reads the position with chess.js (development, center,
   castling, captures, checks, threats, pins, defence, gambits, lines opened); at most three reasons per move.
   Hints: a "Show hints" setting draws the planned move before you move; with it off, a "Hint"
   button shows it once. Hinted answers don't count toward review, so the position stays due.
   **Variations panel**: every variation of the opening in a fixed order, grouped one level deep, each with a
   colored stripe and labelled state (new, learning, learned, practiced, due); ones the moves on the board have
   left are faded. Clicking a variation drills it and "Next variation" carries on from there; a group's name
   opens or closes it.
   A variation isn't drilled on its own when another one asks all of the same moves of you and more, or exactly the
   same moves: variations that differ only in the opponent's last reply are one drill from the learner's side.
   A variation counts as started (learning) once you play one of its own moves, one no other variation of the
   opening shares; shared opening moves don't start every variation at once.
   A variation counts as learned once every one of your moves in it has been played (hints allowed), and as
   practiced once every one has been answered right without a hint. A move played with a hint is recorded as seen
   but stays due, so it comes back for practice.
   **Advanced variations** (setting, off by default): off, only your main move counts where the book has
   several (the one with the most named variations behind it), and variations named after your
   other moves are left out, including after a surprise.
   A variation is **learned** when every move it asks of you was answered correctly without a
   hint and none is due again.
3. **Spaced repetition**: track per position (Leitner boxes); a right answer moves a position up a box only when it is due (early repeats are practice), and a miss sends it back to box 0.
4. **Progress**: per opening, variations learned (every move played, hints allowed), practiced (every move right without a hint) and to review. The rank piece in the top bar opens the Progress page: a rank (Pawn to King, by positions practiced), stat tiles, positions by level (Needs work, Learned, Practiced, Reviewed, Solid, Strong, Mastered), a bar per started opening (mastered = every variation practiced) with a nudge toward the closest, and the weakest positions. Daily streaks: moves played per local day are logged (synced in settings as `days`, merged per day by the larger count); the top bar shows the current streak, and the Progress page shows current and best streak and an 18-week calendar.

## Out of scope (v1)

Accounts, sync, engine analysis, live API calls.

## Later

- Master-game stats from the Lichess opening explorer (needs a token since 2025), fetched once
  by a script and saved to JSON: weight opponent replies by frequency, mark the main move,
  extend variations deeper.

## Known limits

- The tree knows named moves, not good moves: dubious gambits are included.
- Variations are ~4–15 moves deep.
- With Advanced variations off, your main move is guessed (most named variations behind it) until the stats are added.
