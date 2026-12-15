// Plain-words reasons for an opening move, worked out from the position (no engine, no per-opening notes):
// development, the center, castling, captures, threats, pins, gambits and lines opened. Openings are mostly
// about exactly these, so a few of them describe most book moves well.

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const CENTER = ['d4', 'e4', 'd5', 'e5'];
const FILES = 'abcdefgh';
const RAYS = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
};
RAYS.q = [...RAYS.b, ...RAYS.r];

const sq = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? `${FILES[f]}${r + 1}` : null);
const xy = (s) => [FILES.indexOf(s[0]), Number(s[1]) - 1];
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** The same position with `color` to move (no en passant), so we can ask what that side's pieces could do. */
function asMover(pos, color) {
  const f = pos.fen().split(' ');
  f[1] = color;
  f[3] = '-';
  try { return new pos.constructor(f.join(' ')); } catch { return null; } // e.g. the other king left in check
}
const canMove = (pos, square) => (pos ? pos.moves({ square }).length > 0 : false);
const canCastle = (pos) => (pos ? pos.moves().some((m) => m.startsWith('O-O')) : false);

/** Pieces of `color` on the board, as {square, type}. */
function pieces(pos, color) {
  return pos.board().flat().filter((p) => p && p.color === color);
}

/**
 * Why `san` is played in `before` (a chess.js game; its history is used to spot recaptures), as one sentence,
 * e.g. "Develops the knight, attacks the pawn on e5 and eyes the center (d4 and e5)." Empty if nothing stands out.
 * With `goal`, the same as what to aim for, without naming the move: "Develop the knight, attack the pawn on e5…".
 */
export function explainMove(before, san, goal = false) {
  const pos = new before.constructor(before.fen());
  const m = pos.move(san);
  const me = m.color, them = me === 'w' ? 'b' : 'w';
  const home = me === 'w' ? '1' : '8';
  const last = before.history({ verbose: true }).at(-1);
  const said = [];

  if (m.flags.includes('k')) said.push('castle: the king tucks in behind its pawns and the rook comes toward the center');
  if (m.flags.includes('q')) said.push('castle queenside: the king steps aside and the rook lands on the d-file');

  if (before.inCheck()) said.push(m.piece === 'k' ? 'step out of check' : 'block the check');

  if (m.captured) {
    said.push(last?.to === m.to && last.captured ? `recapture on ${m.to}` : `take the ${NAME[m.captured]} on ${m.to}`);
  }
  if (pos.inCheck()) said.push('give check');

  // Pins: a long-range piece now lines up an enemy piece in front of its king or queen.
  if (RAYS[m.piece]) {
    for (const [dx, dy] of RAYS[m.piece]) {
      let [x, y] = xy(m.to), first = null;
      for (;;) {
        x += dx; y += dy;
        const s = sq(x, y);
        if (!s) break;
        const p = pos.get(s);
        if (!p) continue;
        if (p.color !== them) break;
        if (!first) { first = { ...p, s }; continue; }
        if ((p.type === 'k' || p.type === 'q') && VALUE[p.type] > VALUE[first.type]) {
          said.push(`pin the ${NAME[first.type]} on ${first.s} to the ${NAME[p.type]}`);
        }
        break;
      }
    }
  }

  // Development.
  if (m.piece === 'b' && ['b2', 'g2', 'b7', 'g7'].includes(m.to)) said.push('fianchetto the bishop onto the long diagonal');
  else if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === home) said.push(`develop the ${NAME[m.piece]}`);
  if (m.piece === 'p' && ['b3', 'g3', 'b6', 'g6'].includes(m.to) && m.from[1] === (me === 'w' ? '2' : '7')) {
    said.push(`make room to fianchetto the bishop on ${m.to[0]}${me === 'w' ? '2' : '7'}`);
  }

  // Threats: the best enemy piece the moved piece now hits that is loose or worth more.
  const hit = pieces(pos, them)
    .filter((p) => p.type !== 'k' && pos.attackers(p.square, me).includes(m.to))
    .filter((p) => VALUE[p.type] > VALUE[m.piece] || !pos.isAttacked(p.square, them))
    .sort((a, b) => VALUE[b.type] - VALUE[a.type])[0];
  if (hit && !said.some((s) => s.includes(hit.square))) said.push(`attack the ${NAME[hit.type]} on ${hit.square}`);

  // f7/f2: the pawn only the king guards, the classic early target.
  const weak = them === 'b' ? 'f7' : 'f2';
  if (pos.get(weak)?.type === 'p' && pos.get(weak)?.color === them && pos.attackers(weak, me).includes(m.to)
    && !m.captured) said.push(`aim at the weak ${weak} pawn`);

  // Defence: one of our pieces was hanging and now isn't.
  const guarded = pieces(before, me).filter((p) => p.square !== m.from
    && before.isAttacked(p.square, them) && !before.isAttacked(p.square, me)
    && pos.get(p.square)?.color === me && pos.attackers(p.square, me).includes(m.to))[0];
  if (guarded) said.push(`defend the ${NAME[guarded.type]} on ${guarded.square}`);

  // Retreat: the piece was under attack and now isn't.
  if (!m.captured && !before.inCheck() && before.isAttacked(m.from, them) && !pos.isAttacked(m.to, them) && m.piece !== 'p') {
    said.push(`move the ${NAME[m.piece]} out of attack`);
  }

  // Gambit: the moved piece can be taken for free.
  if (!m.captured && pos.isAttacked(m.to, them) && !pos.isAttacked(m.to, me)) {
    said.push(m.piece === 'p' ? 'offer a pawn (a gambit) for quicker development or the center'
      : `offer the ${NAME[m.piece]}`);
  }

  const was = asMover(before, me), now = asMover(pos, me);
  if (!m.flags.includes('k') && !m.flags.includes('q') && !canCastle(was) && canCastle(now)) said.push('clear the way to castle');

  // The center.
  if (m.piece === 'p' && CENTER.includes(m.to)) said.push('stake a claim in the center');
  else {
    const eyes = CENTER.filter((s) => pos.attackers(s, me).includes(m.to));
    if (eyes.length && m.piece !== 'k') said.push(`eye the center (${list(eyes)})`);
  }

  // Lines opened for pieces that were stuck.
  const freed = pieces(pos, me).filter((p) => (p.type === 'b' || p.type === 'q') && p.square !== m.to
    && !canMove(was, p.square) && canMove(now, p.square)).map((p) => `${NAME[p.type]} on ${p.square}`);
  if (freed.length && !before.inCheck()) said.push(`open lines for the ${list(freed)}`);

  // Reasons are written as instructions ("develop the knight"); a description conjugates each one's verb.
  const top = said.slice(0, 3)
    .map((r) => (goal ? r : r.replace(/^\w+/, (v) => `${v}${v.endsWith('o') ? 'es' : 's'}`)));
  if (!top.length) return '';
  const text = top.length === 1 ? top[0] : `${top.slice(0, -1).join(', ')} and ${top.at(-1)}`;
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}
