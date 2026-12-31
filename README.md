# ChessPuppy

A browser-based chess opening trainer: **https://plars.github.io/chesspuppy/**

ChessPuppy is a fully free and open source program to help learn chess openings.
It supports a large library of established openings with explanations, and also
allows you to practice variations to help learn what to do when things don't go
according to plan, because let's face it... can you really expect your opponent
to play by the book? It also allows you to practice both sides of well-known
"trick" openings so that you don't get caught off guard by them.

You can favorite the openings you want to focus on, keep coming back to them,
and use spaced repetition to help cement what you've learned. Have fun learning
and practicing, and climb the ranks that reward you for returning to drill what
you've learned each day.

## Accounts (optional)

Everything works without an account and your progress can be saved in the
browser. However, creating an account and logging in allows you to automatically
sync your progress across devices and avoids accidenally losing track of where
you were, or losing your ranks gained through steady progress.

Sign-ins are supported for Google, GitHub, or an emailed code, so there's no
password to save.

## Credits and license

- Opening names and variations: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0)
- Trick openings (`data/tricks.json`): lines and descriptions based on Wikipedia's articles on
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
