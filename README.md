# ChessPuppy

A browser-based chess opening trainer: **https://plars.github.io/chesspuppy/**

Pick an opening, and ChessPuppy plays the other side,
choosing among the known book variations so you learn what to do when your opponent deviates.
Misses come back sooner (spaced repetition); progress is stored in your browser.
Star openings to pin them to a Favorites list at the top of the picker.

## Run locally

No build step and no dependencies to install:

```sh
python3 -m http.server
# open http://localhost:8000
```

Tests (Node 18+, built-in runner): `node --test`

Rebuild the opening tree after updating `data/raw/*.tsv`: `node scripts/build-tree.mjs`

## Accounts (optional)

Everything works without an account; progress is kept in the browser. Signing in (GitHub, Google or an emailed code)
syncs progress across devices through [Supabase](https://supabase.com). Guests never load the
Supabase library.

- Database setup: run `supabase/schema.sql` once in the Supabase SQL editor.
- `.github/workflows/keepalive.yml` pings the database every 3 days so the free project isn't paused.

## Credits and license

- Opening names and variations: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0)
- Trick openings (`data/tricks.json`): lines and descriptions paraphrased from English Wikipedia's articles on
  each trap, e.g. [Scholar's mate](https://en.wikipedia.org/wiki/Scholar%27s_mate) and
  [Légal Trap](https://en.wikipedia.org/wiki/L%C3%A9gal_Trap) ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/))
- Move notes (`data/notes/`): written in our own words, drawing on Wikibooks'
  [Chess Opening Theory](https://en.wikibooks.org/wiki/Chess_Opening_Theory) and Wikipedia
  ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/))
- Board: [chessground](https://github.com/lichess-org/chessground) (GPL-3.0-or-later)
- Pieces: cburnett set by [Colin M.L. Burnett](https://en.wikipedia.org/wiki/User:Cburnett), via [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces) (GPL-2.0-or-later)
- Move rules: [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause)
- Accounts: [supabase-js](https://github.com/supabase/supabase-js) (MIT)

ChessPuppy is licensed under the GNU GPL v3 or later; see [LICENSE](LICENSE).
