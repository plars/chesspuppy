// Hand-written move notes: what a move is for, plus squares and arrows to show on the board.
// Pure logic: no DOM, no storage, no network.
//
// A note is a string, or { t: text, sq: ['f7'], ar: ['c4f7'] }. Book notes live in data/notes/<family>.json, one
// file per opening family (listed in data/notes/index.json), keyed by the moves that reach the move explained:
// { "e4 e5 Nf3 Nc6 Bc4": { ... } }. Trick openings keep theirs in data/tricks.json, in the same form.

export const MAX_TEXT = 240;

/** data/notes file name for a family: "Italian Game" -> "italian-game". */
export const slugOf = (family) => family.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const noteText = (x) => (typeof x === 'string' ? x : x?.t ?? '');

/** Chessground shapes for a note: its squares circled, its arrows drawn; green for your move, red for theirs. */
export function noteShapes(x, yours) {
  if (!x || typeof x === 'string') return [];
  const brush = yours ? 'paleGreen' : 'paleRed';
  return [
    ...(x.sq ?? []).map((s) => ({ orig: s, brush: yours ? 'green' : 'red' })),
    ...(x.ar ?? []).map((a) => ({ orig: a.slice(0, 2), dest: a.slice(2, 4), brush })),
  ];
}

const SQUARE = /^[a-h][1-8]$/;
/** What's wrong with a note's form, or '' (tests run this on every note). */
export function noteProblem(x) {
  const t = noteText(x);
  if (!t) return 'no text';
  if (t.length > MAX_TEXT) return `text over ${MAX_TEXT} characters`;
  if (typeof x === 'string') return '';
  const extra = Object.keys(x).filter((k) => !['t', 'sq', 'ar'].includes(k));
  if (extra.length) return `unknown field ${extra[0]}`;
  if (!(x.sq ?? []).every((s) => SQUARE.test(s))) return 'bad square';
  if (!(x.ar ?? []).every((a) => a.length === 4 && SQUARE.test(a.slice(0, 2)) && SQUARE.test(a.slice(2)) && a.slice(0, 2) !== a.slice(2))) return 'bad arrow';
  return '';
}
