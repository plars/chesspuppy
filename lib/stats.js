// Player stats derived from saved progress ({ "<moves>": { box, s, d, due, misses, t } }, see drill.js grade).

/** Levels shown to the player, lowest first. "Learned" is a move done with a hint; then box 1-5 (memory of 0, 7, 21, 60, 150+ days). */
export const LEVELS = ['Needs work', 'Learned', 'Practiced', 'Reviewed', 'Solid', 'Strong', 'Mastered'];

/** Index into LEVELS: a hint-only entry is "Learned", a missed one "Needs work", box n (n >= 1) is level n + 1. */
export const levelOf = (e) => (e.hint ? 1 : e.box ? e.box + 1 : 0);

/** Ranks earned by positions practiced (answered right without a hint). */
export const RANKS = [
  { name: 'Pawn', icon: '♟', at: 0 },
  { name: 'Knight', icon: '♞', at: 10 },
  { name: 'Bishop', icon: '♝', at: 30 },
  { name: 'Rook', icon: '♜', at: 75 },
  { name: 'Queen', icon: '♛', at: 150 },
  { name: 'King', icon: '♚', at: 300 },
];

/** The rank for `practiced` positions, plus the next rank and how far it is (next is undefined at the top). */
export function rankFor(practiced) {
  const i = RANKS.findLastIndex((r) => practiced >= r.at);
  const next = RANKS[i + 1];
  return { ...RANKS[i], next, toNext: next ? next.at - practiced : 0 };
}

/** Counts per level, positions practiced (box 1+), and positions played since local midnight. */
export function positionStats(progress, now) {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const levels = LEVELS.map(() => 0);
  let practiced = 0, today = 0;
  for (const e of Object.values(progress)) {
    levels[levelOf(e)]++;
    if (e.box >= 1) practiced++;
    if (e.t >= midnight) today++;
  }
  return { seen: Object.keys(progress).length, practiced, today, levels };
}
