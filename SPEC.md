# ChessPuppy — Spec

A chess opening trainer.

## Goal

Drill well-known chess openings from either side, including the "what if" deviations:
the opponent does not always follow the main line, and you must know the book reply.

## Stack

- Plain HTML + vanilla JS (ES modules). No build step, no bundler.
- `vendor/`: chess.js (rules, PGN), chessground (board UI, GPL-3, so the app is GPL-3 if distributed).
- Progress in `localStorage`, with JSON export/import; optional account sync (see Accounts).
- Run locally: `python3 -m http.server` → http://localhost:8000
- Tests: `node --test` (built-in runner, no deps).
- Hosting: GitHub Pages at https://chesspuppy.com/ (`main`) and https://chesspuppy.com/test/ (`test`),
  published by `.github/workflows/pages.yml` after the tests of both branches pass. File URLs get the
  commit id (`?v=dev` → `?v=<sha>`) so browsers never mix fresh and cached files.
- Responsive: board fills width on phones; tap and drag both work. From 1440px wide the page and board grow.

## Data

- Source: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings), CC0.
  ~3,500 named variations (ECO, name, PGN) in `a.tsv` … `e.tsv`.
- `scripts/build-tree.mjs` merges all variations into one move tree → `data/tree.json`.
  Each node: the SAN move, an opening name if that position is named, and child moves.
- Run once (or when upstream updates); the output is committed and shipped.
- `scripts/fetch-stats.mjs` → `data/stats.json`: lichess explorer play counts per book move
  (`{ "<moves>": { "<san>": [games, white score %] } }`), from blitz/rapid/classical games of players rated
  1600–2200. Needs a lichess token (`LICHESS_TOKEN`, no scopes); resumable; ~2.5 h for all ~6,300 positions.
  Fetched once and committed. Without it the app falls back to counting named variations.
- `data/notes/<family>.json` (listed in `data/notes/index.json`; `common.json` holds first moves shared by many
  families and is loaded with any of them): hand-written move notes for one opening family,
  keyed by the moves that reach the move explained: `{ "e4 e5 Nf3 Nc6 Bc4": { "t": text, "sq": ["f7"],
  "ar": ["c4f7"] } }` (a plain string is a note with no marks; see `lib/notes.js`). A drill fetches `common.json`,
  its family's file and the files of every opening named along its lines (`d.groupsAlong`), each once, and puts
  their notes on the book's nodes (`x`); a test checks every drill can reach all its notes this way. A note replaces the generated move
  explanation, for your moves (hint, confirmation) and the opponent's (status); `sq` squares are marked (a green circle
  for your move's note, red corner brackets for the opponent's) and `ar` arrows drawn (pale green / pale red). Families without a file keep the
  generated text. `tests/notes.test.mjs` checks every key is a book line, the form, and that arrows start on a
  piece and cross at most one enemy piece (a pin). Notes are paraphrased (Wikibooks, Wikipedia; credited).
- `data/tricks.json`: hand-written trick openings (traps that end in mate), each with the side that sets it, an
  about text, a "Mating line", a "Defended" line (and optionally others, like the Siberian's "Queen given up"),
  and `notes` keyed by moves: shown instead of the general move explanation, for your moves and the
  opponent's; `??` marks the defender's losing move(s). Every line asks the attacker for a move of its own. Paraphrased from
  Wikipedia (CC BY-SA 4.0, credited in README and About). `tests/tricks.test.mjs` checks every line with chess.js
  and that mating lines end in mate. In the app each trick is its own small tree (`trickTree`), never merged into
  the book; a `bad` move is offered to the attacker as an opponent reply but never accepted from the defender
  (see `bookMoves`). The picker lists them last, in "Trick openings", as two rows: "<name>" (set the trap) and "<name> Defense".
  Each trick has a stable `id`; its progress is saved under `trick:<id> <moves>` (a view in `progressFor`), so
  tricks and book openings never share entries even where the moves match. Tricks can be favorited with a ◇/◆
  (keys `trick:<id>` and `trick:<id> defense`), shown with the other favorites.
- `lib/about.js`: a short background text per opening family, shown under the board ("About the …", closed by default).
- `data/about/<family slug>.json` (listed in `data/about/index.json`): a hand-written background per variation, keyed by full name, fetched the first time one of that family's variations is opened. It is shown after the family text in the drill's About panel and in the ⓘ popover, which variation rows now have too. `tests/about.test.mjs` checks that a family with a file covers every variation, with texts of 60-360 characters.

## Features

1. **Pick**: search/browse openings by name or ECO. Side defaults to **Recommended** (from the
   opening's name, e.g. "Defense" → Black, "Opening"/"Game"/"Attack"/"System" → White; otherwise
   whoever plays the variation's last move); White or Black overrides it. A star marks an opening as a
   favorite; favorites are listed first. Above the list (not while searching), a start card: a one-line "Continue" button reopens
   the opening of the last variation played (from the history), or for someone new, three first openings
   (Italian Game as White, Caro-Kann and Slav as Black). A search lists openings whose own name matches first.
   The top bar, "Play as" and the search box stay in place; only the list under them scrolls.
   **Site tour** (`STOPS` in app.js): a welcome card mid-screen, then a speech bubble that opens each screen it talks about (6 stops in all): a
   first move on the board, the reasons and ◀ ▶, ranks and streaks, the settings menu, and the sign-in window (what an
   account is for; signed in, the account button instead), then back to the openings list. What it's about is outlined in yellow
   and the rest of the page is dimmed; the bubble is cream in both themes and never covers the board. "Skip tour" is on every stop but the last, whose "Start playing" does the same. It starts by itself once, on the
   first visit of someone with no progress (`tour` = `done` in localStorage after that, not synced); its
   board is a demo: moves there never count toward progress, streaks or history. Leaving the tour's screen, or picking an opening, ends it. "Take the tour" in the ☰ menu runs
   it again. Arrows are on while it runs.
2. **Drill**: each run heads for one named **variation**, shown as "Goal: …" (named relative to the picked opening, which stays the page title; the
   subtitle names the position reached, "Now: Giuoco Piano (C50)"): half-learned
   ones first, then due reviews, then new ones, in the panel's order, without repeating one
   in a session until all have come up. The app plays the opponent's moves. If the variation ends
   on the opponent's move and the book has a reply, you answer it too. On your turn any book move
   is correct; another one switches to a variation it leads to. A wrong move (anything but the move being
   practiced, even one that's book in another line) counts as a miss: "✗ d4 isn't the move here. Try Nf3.", the board shakes once (not with reduced
   motion), and you retry. The status sets apart your move's result (with "N in a row" from 3 right moves without
   help), the opponent's move and its note, and a "Your move." prompt. **Sounds** (setting, on by default):
   short Web Audio tones for moves, captures, right and wrong answers. "Next variation" moves on; "Start over" replays the run.
   **Opponent deviations** (setting `deviations`, stored as `surprises` before the rename; off by default): at each opponent move with other book replies, a 35%
   chance it plays one of those instead, picked by how often club players play each. A callout names both moves and the variation it now heads
   for, and asks what the move changed.
   Walkthrough: the first time through a variation (until every one of your positions in it has a progress
   entry), hints are on whatever the setting, with why each move is played (your
   moves only: those are what you learn). After that, reviews show no help unless "Show hints" is on, which gives
   the same move-and-reason hints as a refresher. After a right move made without help, the status gives its
   reasons. Explanations come from lib/explain.js, which reads the position with chess.js (development, center,
   castling, captures, checks, threats, pins, defence, gambits, lines opened); at most three reasons per move.
   Hints: a "Show hints" setting draws the planned move before you move; with it off, a "Hint"
   button shows it once. Hinted answers don't count toward review, so the position stays due.
   **Move review**: ◀ and ▶ under the board (or the ← and → keys) step through the moves played so far in
   this run, showing each position with its move's explanation and note marks, and, with hints on, your next
   move. ▶ at the current position plays the next move: the opponent's at once, or yours for you (shown by name, without a ✓), explained
   like a hinted move and graded like one (seen, still due). Typing a move while reviewing returns to the
   current position first.
   **Variations panel**: every variation of the opening in a fixed order: the ones you'll meet most first,
   by games reaching the variation's last position divided by 1.5 for each move it asks of you (so short common lines
   come before long ones and rare gambits last; a group goes where its first variation would; without play
   counts, book order), grouped one level deep, each with a
   colored stripe and a **mastery gauge** (see 3) with its percent; marks: ○ new, ! a move missed last time,
   ↻ due. Ones the moves on the board have left are faded. Clicking a variation drills it and "Next variation" carries on from there; a group's name
   opens or closes it.
   A variation isn't drilled on its own when another one asks all of the same moves of you and more, or exactly the
   same moves: variations that differ only in the opponent's last reply are one drill from the learner's side.
   A variation counts as started (learning) once you play one of its own moves, one no other variation of the
   opening shares; shared opening moves don't start every variation at once.
   A move played with a hint is recorded as seen but stays due, so it comes back for practice. The end of a
   run shows the variation's mastery and its change, and names a move missed in it: in the status, and in a
   card over the board with confetti (none with reduced motion) and Repeat / Next variation buttons; × or a
   click beside the card shows the board.
   **Advanced variations** (setting, off by default): off, only your main move counts where the book has
   several (the one club players play most, from `data/stats.json`), and variations named after your
   other moves are left out, including after a deviation. Main moves follow club popularity, not theory:
   e.g. as Black in the Sicilian, 2...Nc6 lines are drilled and the Najdorf is not.
   **Accessibility**: moves can be typed (SAN), the opponent's move is announced to screen readers, and the
   board can be read as text.
3. **Spaced repetition and mastery**: memory is tracked per position with FSRS-5 (default weights; `grade` in
   lib/drill.js): stability `s` (days until recall odds fall to 90%, also the wait until due) and difficulty `d`.
   Right without a hint (Good) raises stability, more after a longer gap; a right answer before it's due is
   practice and changes nothing, except once right after a miss (FSRS-5 same-day review: stability x1.4);
   a retry right after seeing the answer isn't graded, and several wrong tries on one move count as one miss; a miss (Again) lowers it but keeps part of it. Older Leitner saves convert on
   read (box n → stability of its old wait). `box` is still stored, now as a level derived from stability
   (1 = right without a hint, then 7/21/60/150 days), for levels, ranks and older clients.
   A position's fill = log-scaled stability (full at 60 days) × recall odds now, so it fades between reviews.
   A variation's mastery = average fill of its own moves (ones no other variation of the opening shares;
   unplayed = 0), so practicing one line never raises another; it is reviewed as a whole line.
   An opening's mastery = average fill of all your moves in it, shared ones counted once; mastered at 90%.
4. **Progress**: per opening in the picker, mastery and variations to review. The rank piece in the top bar opens the Progress page: a rank (Pawn to King, by positions practiced), stat tiles, positions by level (Needs work, Learned, Practiced, Reviewed, Solid, Strong, Mastered), the last 10 variations played to the end (`lib/history.js`; synced in settings as `history`, newest run per variation and side kept; tapping one drills it again), a mastery bar per started opening with a nudge toward the closest to mastered, and the weakest positions. Daily streaks: moves played per local day are logged (synced in settings as `days`, merged per day by the larger count); the top bar shows the current streak, and the Progress page shows current and best streak and an 18-week calendar.

5. **Accounts** (optional; guests use everything without one): sign in with an emailed code, GitHub or
   Google via Supabase (no passwords stored). A signed-in player can pick a display name on the Account page (`lib/names.js`: 2–24 letters, numbers,
   spaces and . _ - ', no profanity; checked in the browser only for now, synced in settings as `name`).
   Progress, settings, favorites and streak days sync to one
   `user_data` row per user per site (`main`/`test`, so the test site can't touch real progress), merged per
   position by latest answer. Supabase is loaded only for people who sign in. Database setup:
   `supabase/schema.sql` (row-level security, row size cap, self-service account deletion);
   `.github/workflows/keepalive.yml` pings it every 3 days so the free project isn't paused.
6. **Usage counts**: hourly totals of page loads, drills started (first move of a run) and drills finished, split by
   signed in or not. No IDs, cookies or browser storage; the tour, local copies and the return from signing in aren't
   counted. `countEvent` in `app.js` calls `count_event` (`supabase/schema.sql`), which accepts only those names;
   `tests/count-event.sh` checks that callers can't store or read anything else (needs podman; not run in CI).
7. **Pages**: About ChessPuppy (`about.html`), Privacy, Terms.

## Out of scope

Engine analysis, live API calls.

## Later

- Extend variations deeper using explorer stats.

## Known limits

- The tree knows named moves, not good moves: dubious gambits are included.
- Variations are ~4–15 moves deep.
- Positions are keyed by move order, so transpositions count as separate positions.
- Play counts are a one-time snapshot; rerun `scripts/fetch-stats.mjs` to refresh them.
