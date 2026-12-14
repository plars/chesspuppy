// Player stats derived from saved progress ({ "<moves>": { box, due, misses, t } }); nothing extra is stored.

/** Leitner box -> mastery level shown to the player (boxes wait 0, 1, 3, 7, 21, 60 days). */
export const LEVELS = ['Needs work', 'Seen once', 'Learned', 'Solid', 'Strong', 'Mastered'];

/** Ranks earned by positions learned (box 2 or higher: right at least twice in a row). */
export const RANKS = [
  { name: 'Pawn', icon: '♟', at: 0 },
  { name: 'Knight', icon: '♞', at: 10 },
  { name: 'Bishop', icon: '♝', at: 30 },
  { name: 'Rook', icon: '♜', at: 75 },
  { name: 'Queen', icon: '♛', at: 150 },
  { name: 'King', icon: '♚', at: 300 },
];

/** The rank for `learned` positions, plus the next rank and how far it is (next is undefined at the top). */
export function rankFor(learned) {
  const i = RANKS.findLastIndex((r) => learned >= r.at);
  const next = RANKS[i + 1];
  return { ...RANKS[i], next, toNext: next ? next.at - learned : 0 };
}

/** Counts per mastery level, positions learned, and positions practiced since local midnight. */
export function positionStats(progress, now) {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const levels = LEVELS.map(() => 0);
  let learned = 0, today = 0;
  for (const e of Object.values(progress)) {
    levels[e.box]++;
    if (e.box >= 2) learned++;
    if (e.t >= midnight) today++;
  }
  return { seen: Object.keys(progress).length, learned, today, levels };
}
