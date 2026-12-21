// ?v=dev on our own files is replaced with the commit id at deploy (.github/workflows/pages.yml) so browsers never mix cached versions.
import { Chess } from './vendor/chess.js?v=dev';
import { Chessground } from './vendor/chessground/chessground.min.js?v=dev';
import * as d from './lib/drill.js?v=dev';
import { mergeProgress, mergeSettings, countChanged } from './lib/sync.js?v=dev';
import * as fav from './lib/favorites.js?v=dev';
import { ABOUT } from './lib/about.js?v=dev';
import * as st from './lib/stats.js?v=dev';
import * as streak from './lib/streak.js?v=dev';
import * as hist from './lib/history.js?v=dev';
import * as notes from './lib/notes.js?v=dev';
import { nameProblem, tidyName, MAX as NAME_MAX } from './lib/names.js?v=dev';
import { explainMove } from './lib/explain.js?v=dev';
import * as search from './lib/search.js?v=dev';

const $ = (id) => document.getElementById(id);
const book = await (await fetch('data/tree.json?v=dev')).json();
let tree = book; // the tree being drilled: the book, or a trick opening's own tree
// How often each move is played: optional, the drill falls back to the tree's shape without it.
const stats = await fetch('data/stats.json?v=dev').then((r) => (r.ok ? r.json() : null)).catch(() => null);
if (stats) d.addStats(book, stats);

// Hand-written move notes, one file per family, fetched the first time that family is drilled (lib/notes.js).
const notesIndex = fetch('data/notes/index.json?v=dev').then((r) => (r.ok ? r.json() : [])).catch(() => []);
const notesLoaded = new Map(); // family slug -> promise, settled once its notes are on the book's nodes
function loadNotes(family) {
  const slug = notes.slugOf(family);
  if (slug !== 'common') loadNotes('common'); // first moves shared by many families
  if (!notesLoaded.has(slug)) {
    notesLoaded.set(slug, notesIndex.then((have) => have.includes(slug) && fetch(`data/notes/${slug}.json?v=dev`)
      .then((r) => r.json())
      .then((all) => {
        for (const [moves, x] of Object.entries(all)) {
          const node = d.nodeAt(book, moves.split(' '));
          if (node) node.x = x;
        }
      })).catch((err) => console.warn('move notes not loaded', err)));
  }
  return notesLoaded.get(slug);
}
// Hand-written background per variation, one file per family (data/about/<slug>.json, { full name: text }),
// fetched the first time a family's variation is opened; the family blurb in lib/about.js is the fallback.
const aboutIndex = fetch('data/about/index.json?v=dev').then((r) => (r.ok ? r.json() : [])).catch(() => []);
const aboutLoaded = new Map(); // family slug -> promise of { name: text }
function loadVarAbout(family) {
  const slug = notes.slugOf(family);
  if (!aboutLoaded.has(slug)) {
    aboutLoaded.set(slug, aboutIndex.then((have) => (have.includes(slug)
      ? fetch(`data/about/${slug}.json?v=dev`).then((r) => r.json()) : {}))
      .catch((err) => { console.warn('variation about not loaded', err); return {}; }));
  }
  return aboutLoaded.get(slug);
}
/** Fill a variation's own background into `el` (hidden when it has none yet). */
function showVarAbout(o, el) {
  const family = d.groupOf(o.name);
  el.hidden = true;
  el.dataset.for = o.name;
  if (o.name === family || o.tree) return;
  loadVarAbout(family).then((all) => {
    const text = all[o.name];
    if (!text || el.dataset.for !== o.name) return; // a later drill or popover took this spot

    const b = document.createElement('strong');
    b.textContent = `${o.name.slice(o.name.indexOf(':') + 1).trim() || o.name}: `;
    el.replaceChildren(b, text);
    el.hidden = false;
  });
}
const openings = d.listOpenings(book);
// Trick openings: each has its own small tree (kept out of the book) and two rows, attack and defense.
const trickData = await fetch('data/tricks.json?v=dev').then((r) => (r.ok ? r.json() : [])).catch(() => []);
const tricks = trickData.map((t) => {
  const own = d.trickTree(t);
  own.k = `trick:${t.id}`; // progress for a trick is saved under this prefix, apart from the book's (see progressFor)
  ABOUT[t.name] = ABOUT[`${t.name} Defense`] = t.about;
  const mate = t.lines.find((l) => /Mating line$/.test(l.name));
  const moves = d.formatLine(mate.moves.split(' ').map((m) => m.replace(/\?\?$/, '')));
  const defender = t.attacker === 'white' ? 'black' : 'white';
  return {
    name: t.name,
    attack: { name: t.name, eco: '', path: [], tree: own, side: t.attacker, role: 'attack', moves, key: own.k },
    defend: { name: `${t.name} Defense`, eco: '', path: [], tree: own, side: defender, role: 'defend', moves, key: `${own.k} defense` },
  };
});
/** Where a saved progress key belongs: { tree, path, name, eco }. Trick keys start with their tree's prefix. */
function lookup(key) {
  const [head, ...rest] = d.pathOf(key);
  const t = head?.startsWith('trick:') && tricks.find((x) => x.attack.tree.k === head);
  if (!t) return { tree: book, path: d.pathOf(key), ...d.nameAt(book, d.pathOf(key)) };
  return { tree: t.attack.tree, path: rest, name: d.nameAt(t.attack.tree, rest).name || t.name, eco: '' };
}
/**
 * The progress entries for one tree, keyed by move path as usual: the book's own, or a view onto a trick's
 * prefixed entries, so practicing a trick never changes the book positions it passes through (and vice versa).
 */
function progressFor(t) {
  if (!t.k) return progress;
  const full = (k) => (k ? `${t.k} ${k}` : t.k);
  return t.view ??= new Proxy({}, { // reads `progress` at each access: sync and import replace that object
    get: (_, k) => (typeof k === 'string' ? progress[full(k)] : undefined),
    set: (_, k, v) => { progress[full(k)] = v; return true; },
  });
}
const P = () => progressFor(tree);
const groups = d.groupOpenings(openings);
const openingByKey = new Map([...openings.map((o) => [d.keyOf(o.path), o]), ...tricks.flatMap((t) => [[t.attack.key, t.attack], [t.defend.key, t.defend]])]);

// Saved settings are prefixed: GitHub Pages project sites share one origin, so bare keys could collide.
// The test site (/chesspuppy/test/) keeps its own copy so experiments can't touch real progress.
const isTestSite = /\/test\/$/.test(location.pathname.replace(/index\.html$/, ''));
const PREFIX = isTestSite ? 'chesspuppy-test:' : 'chesspuppy:';
const store = {
  get: (k) => localStorage.getItem(PREFIX + k),
  set: (k, v) => localStorage.setItem(PREFIX + k, v),
};
if (isTestSite) {
  document.title += ' (test)';
  document.querySelector('.topbar .brand').insertAdjacentHTML('beforeend', '<span class="badge">test</span>');
}
// Carry over values saved before the prefix existed. Copy only values shaped like ours and never
// delete: on a shared origin, a bare key may belong to another app.
const looksOurs = {
  side: (v) => ['auto', 'white', 'black'].includes(v),
  hints: (v) => v === 'on' || v === 'off',
  progress: (v) => {
    try {
      const p = JSON.parse(v);
      return p && typeof p === 'object' && Object.values(p).every((e) => Number.isInteger(e?.box));
    } catch { return false; }
  },
};
for (const [k, ok] of Object.entries(looksOurs)) {
  const old = localStorage.getItem(k);
  if (old !== null && store.get(k) === null && ok(old)) store.set(k, old);
}

let progress = JSON.parse(store.get('progress') ?? '{}');
const save = () => { store.set('progress', JSON.stringify(progress)); scheduleSync(); renderRankBtn(); };

// Moves played per local day, for streaks; seeded from saved progress for players from before streaks existed.
let days = JSON.parse(store.get('days') ?? 'null') ?? streak.seedFromProgress(progress);
// The last variations played to the end, for the Progress page (see lib/history.js). Synced in settings.
let history = hist.mergeHistory(JSON.parse(store.get('history') ?? '[]'), []);
// The site tour (see goTo) starts by itself once, on a new player's first visit.
const firstVisit = store.get('tour') !== 'done' && !Object.keys(progress).length && !history.length;
let tourDrill = false; // the tour has a line on the board to come back to
/** Count one move played now (right, wrong or hinted) toward today's streak. */
function countMove() {
  if (stop !== null) return; // the tour's board is a demo
  if (!runCounted) { runCounted = true; countEvent('drill_start'); }
  days = streak.bump(days, Date.now());
  store.set('days', JSON.stringify(days));
}
/** Top bar: the player's rank piece, which opens the Progress page. Red once they've played today; pops on a rank-up. */
let shownRankAt; // threshold of the rank on display, to spot a rank-up
function renderRankBtn() {
  const ps = st.positionStats(progress, Date.now());
  const rank = st.rankFor(ps.practiced);
  const run = streak.streaks(days, Date.now());
  const btn = $('rank-btn');
  btn.firstChild.textContent = `${rank.icon}\uFE0E`; // text style, so it takes the color (not an emoji)
  btn.lastChild.textContent = run.current > 1 ? run.current : '';
  btn.classList.toggle('today', run.today);
  btn.title = `Your progress · Rank: ${rank.name}${run.current > 1 ? ` · ${run.current}-day streak` : ''}`
    + `${run.today ? ' · played today' : run.current ? ' · play today to keep your streak' : ''}`;
  btn.setAttribute('aria-label', btn.title);
  if (shownRankAt !== undefined && rank.at > shownRankAt) {
    btn.classList.remove('up');
    void btn.offsetWidth; // restart the animation
    btn.classList.add('up');
  }
  shownRankAt = rank.at;
}
renderRankBtn();
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderRankBtn(); }); // a new day
let favorites = JSON.parse(store.get('favorites') ?? '{}'); // { "<moves>": { on, t } }, see lib/favorites.js
const saveFavorites = () => { store.set('favorites', JSON.stringify(favorites)); scheduleSync(); };
function toggleFavorite(o) {
  const key = o.key ?? d.keyOf(o.path);
  favorites = fav.setFavorite(favorites, key, !fav.isFavorite(favorites, key), Date.now());
  saveFavorites();
}
/** Star toggle for one opening: filled when it's a favorite. */
function starButton(o, onToggle) {
  const key = o.key ?? d.keyOf(o.path);
  const on = fav.isFavorite(favorites, key);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `star${on ? ' on' : ''}`;
  b.dataset.key = key;
  b.textContent = o.role ? (on ? '◆' : '◇') : (on ? '★' : '☆'); // a diamond marks trick openings apart from real ones
  b.title = on ? `Remove ${o.name} from favorites` : `Add ${o.name} to favorites`;
  b.setAttribute('aria-label', b.title);
  b.setAttribute('aria-pressed', String(on));
  b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(o); onToggle(b); };
  return b;
}
const recommended = d.recommendedSides(openings);
let sidePref = store.get('side') ?? 'auto'; // 'auto' | 'white' | 'black'
const recFor = (name) => recommended.get(d.familyOf(name));
const Cap = (c) => (c === 'white' ? 'White' : 'Black');
/** True when the user drills the other side of an opening, e.g. White against the Dutch Defense. */
const facing = (name, color) => !!recFor(name) && recFor(name) !== color;
const sideFor = (o) => o.side ?? (sidePref === 'auto' ? recommended.get(d.familyOf(o.name)) : sidePref);
let side; // the color being drilled

// ---------- Picker ----------

function openingRow(o, label, cls = '') {
  const color = sideFor(o);
  // The name button stretches over the whole row (see .pick::after), so the ⓘ can sit right after the name.
  const li = document.createElement('li');
  li.className = `opening-row ${cls}`;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pick';
  btn.textContent = label;
  if (facing(o.name, color)) {
    btn.insertAdjacentHTML('beforeend', ' <span class="pill">you face it</span>');
    btn.title = `${Cap(recFor(o.name))}'s opening: the app plays it and you learn ${Cap(color)}'s replies.`;
  }
  const meta = document.createElement('span');
  meta.className = 'eco';
  meta.id = `meta-${metaIds++}`;
  const tag = sidePref === 'auto' ? ` · ${Cap(color)}` : '';
  const t = o.tree ?? book;
  const head = o.role ? Cap(color) : `${o.eco}${tag}`;
  meta.textContent = `${head}${varSummary(d.variationsIn(t, o.path, color, mine()), color, t)}`;
  btn.setAttribute('aria-describedby', meta.id);
  btn.onclick = () => startDrill(o, color);
  const star = starButton(o, keepPlace);
  li.append(star, btn, ...aboutButton(o), meta);
  return li;
}
let metaIds = 0;

let aboutIds = 0;
/** ⓘ button and popover with the family's background blurb, or nothing if it has none yet. */
function aboutButton(o) {
  const family = d.groupOf(o.name);
  if (!ABOUT[family]) return [];
  const id = `about-${aboutIds++}`;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'info';
  b.textContent = 'i';
  b.setAttribute('popovertarget', id);
  b.setAttribute('aria-label', `About the ${o.name}`);
  b.addEventListener('click', () => showVarAbout(o, pop.querySelector('.var')));
  const pop = document.createElement('div');
  pop.popover = 'auto';
  pop.id = id;
  pop.className = 'help';
  pop.innerHTML = `<h4></h4><p class="moves"></p><p class="text"></p><p class="var" hidden></p>
    <button type="button" popovertarget="${id}" popovertargetaction="hide">Close</button>`;
  pop.querySelector('h4').textContent = o.name;
  pop.querySelector('.moves').textContent = o.moves ?? d.formatLine(o.path);
  pop.querySelector('.text').textContent = ABOUT[family];
  return [b, pop];
}

/** An opening's mastery (0-1): the average fill of every one of your moves in `vars`, shared ones counted once. */
function openingFill(vars, color, now, t = tree) {
  const keys = new Set(vars.flatMap((v) => d.yourPositions(t, v.path, color)));
  const p = progressFor(t);
  return [...keys].reduce((sum, k) => sum + d.fill(p[k], now), 0) / (keys.size || 1);
}
/** A variation's mastery from its own moves only (see d.mastery), within the opening being drilled. */
const ownMastery = (vpath, now) => d.mastery(tree, vpath, side, P(), now,
  d.ownPositions(tree, d.variationsIn(tree, opening.path, side, mine()), side).get(d.keyOf(vpath)));
/** An opening counts as mastered from this average mastery on. */
const MASTERED = 0.9;

/** " · 12 variations · 40% mastered · 2 to review", leaving out zero counts after the first. */
function varSummary(vars, color, t = tree) {
  if (!vars.length) return '';
  const now = Date.now();
  const { review } = d.tally(t, vars, color, progressFor(t), now);
  const f = Math.round(openingFill(vars, color, now, t) * 100);
  return ` · ${vars.length} variation${vars.length === 1 ? '' : 's'}${f ? ` · ${f}% mastered` : ''}`
    + `${review ? ` · ${review} to review` : ''}`;
}

/** Re-render the list after a star click without the clicked row jumping under the pointer. */
function keepPlace(star) {
  const sec = star.closest('section')?.dataset.sec;
  const top = star.getBoundingClientRect().top;
  renderList();
  const same = document.querySelector(`#openings section[data-sec="${sec}"] .star[data-key="${CSS.escape(star.dataset.key)}"]`);
  if (same) window.scrollBy(0, same.getBoundingClientRect().top - top);
  same?.focus({ preventScroll: true });
}

/** Plain-language help for each ECO section: which first moves it covers, and what that means. */
const SECTION_HELP = {
  A: {
    moves: '1.c4, 1.Nf3, other first moves, and 1.d4 sidelines',
    text: 'White opens with something other than 1.e4 or 1.d4 (most often 1.c4, the English, or 1.Nf3), '
      + 'or plays 1.d4 and Black answers in an unusual way (Dutch, Benoni, Benko). Instead of putting pawns '
      + 'straight in the center, these openings fight for it from the sides, so games tend to be slower and more strategic.',
  },
  B: {
    moves: '1.e4 answered by anything except 1…e5 or 1…e6',
    text: 'White plays 1.e4 and Black lets White take the center at first, then counterattacks it: the Sicilian (1…c5), '
      + 'Caro-Kann (1…c6), Scandinavian (1…d5), Pirc and Modern (1…d6, 1…g6), Alekhine (1…Nf6). '
      + 'Only one side has a pawn in the center, so positions are often unbalanced and sharp.',
  },
  C: {
    moves: '1.e4 e5, and the French (1.e4 e6)',
    text: 'Both sides put a pawn in the center with 1.e4 e5. Lines open quickly and the pieces come out fast: '
      + 'the Italian, Ruy Lopez, Scotch, King\'s Gambit and Petrov are all here. The best place to start if you are new. '
      + 'The French Defense (1.e4 e6) is filed here by tradition, although it plays more like a closed game.',
  },
  D: {
    moves: '1.d4 d5',
    text: 'Both sides claim the center with the queen\'s pawn (1.d4 d5). Pawns tend to lock together, so plans build '
      + 'slowly around controlling key squares: the Queen\'s Gambit (2.c4), Slav, Semi-Slav and Tarrasch. '
      + 'The Grünfeld (1.d4 Nf6 2.c4 g6 3.Nc3 d5) is here too.',
  },
  T: {
    title: 'Trick openings',
    moves: 'Quick traps that end in checkmate',
    text: 'Short traps that can win in a handful of moves. They are fun, but experienced players rarely fall for them, '
      + 'so don\'t build your repertoire on them. They are still worth knowing from both sides: set the trap to see how '
      + 'the mate works, and practice the defense so you spot it and answer it correctly when someone tries it on you.',
  },
  E: {
    moves: '1.d4 Nf6 2.c4',
    text: 'Black answers 1.d4 with 1…Nf6, holds back …d5 and often puts a bishop on the long diagonal (g7 or b7). '
      + 'Black lets White build a big center and then challenges it: the King\'s Indian, Nimzo-Indian, Queen\'s Indian '
      + 'and Bogo-Indian, plus White\'s Catalan.',
  },
};

const collapsed = new Set(JSON.parse(store.get('collapsed') ?? '[]')); // section letters the user folded

/**
 * A collapsible section: heading (with its first moves and an ⓘ button) and its rows.
 * Open unless the user folded it; always open while searching so no match is hidden.
 */
function sectionEl(letter, rows, searching) {
  const help = SECTION_HELP[letter];
  const title = help.title ?? d.ECO_SECTIONS[letter];
  const id = `section-help-${letter}`;
  const sec = document.createElement('section');
  sec.dataset.sec = letter;
  // A heading with a show/hide button, not <details>: a <summary> can't hold the ⓘ button for screen readers.
  sec.innerHTML = `<div class="section-head"><h3><button type="button" class="fold"></button></h3><button type="button" class="info"
      popovertarget="${id}" aria-label="What are ${title.toLowerCase()}?">i</button>
      <p class="moves"></p></div><ul></ul>
    <div popover id="${id}" class="help"><h4></h4><p class="moves"></p><p class="text"></p>
      ${help.title ? '' : '<p class="muted small">Sections follow the ECO codes (A–E) that chess books and databases use.</p>'}
      <button type="button" popovertarget="${id}" popovertargetaction="hide">Close</button></div>`;
  sec.querySelector('.fold').textContent = help.title ?? `${title} (${letter})`;
  sec.querySelector('.help h4').textContent = title;
  for (const el of sec.querySelectorAll('.moves')) el.textContent = help.moves;
  sec.querySelector('.help .text').textContent = help.text;
  sec.querySelector('ul').append(...rows);
  foldable(sec, letter, searching);
  return sec;
}
/** Show/hide a section's list from its heading button (or a click anywhere on the head), remembering the choice. */
function foldable(sec, key, searching) {
  const btn = sec.querySelector('.fold'), list = sec.querySelector('ul');
  const set = (open) => { btn.setAttribute('aria-expanded', String(open)); list.hidden = !open; };
  set(searching || !collapsed.has(key));
  sec.querySelector('.section-head').onclick = (e) => {
    if (e.target.closest('.info')) return;
    const open = list.hidden;
    set(open);
    if (searching) return; // forced open for search; don't overwrite the saved choice
    if (open) collapsed.delete(key); else collapsed.add(key);
    store.set('collapsed', JSON.stringify([...collapsed]));
    touchSettings();
  };
}

/** Favorites, pinned above the ECO sections. Collapsible like them; always open while searching. */
function favoritesEl(rows, searching) {
  const sec = document.createElement('section');
  sec.dataset.sec = 'fav';
  sec.className = 'favorites';
  sec.innerHTML = `<div class="section-head"><h3><button type="button" class="fold"><span aria-hidden="true">★</span> Favorites</button></h3>
    <p class="moves">Tap ★ or ◆ again to remove one.</p></div><ul></ul>`;
  sec.querySelector('ul').append(...rows);
  foldable(sec, 'fav', searching);
  return sec;
}

/** First openings to suggest to someone new: one for White, one for Black against each main first move. */
const STARTERS = [
  { name: 'Italian Game', color: 'white', line: 'White · Bishop to c4, eyes on f7. The classic first opening.' },
  { name: 'Caro-Kann Defense', color: 'black', line: 'Black vs 1.e4 · Solid pawns, few early traps.' },
  { name: 'Slav Defense', color: 'black', line: 'Black vs 1.d4 · Pawns on c6 and d5 hold the center.' },
];
/**
 * Top of the list, when not searching: one tap to carry on with the opening played last, or, for someone new,
 * three good first openings.
 */
function startEl() {
  const sec = document.createElement('section');
  sec.className = 'start';
  const last = history[0] && openingByKey.get(history[0].root);
  const card = (title, sub, onclick, cls = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `start-btn ${cls}`;
    b.innerHTML = '<strong></strong><span></span>';
    b.firstChild.textContent = title;
    b.lastChild.textContent = sub;
    b.onclick = onclick;
    return b;
  };
  const due = d.dueReview(book, groups, progress, Date.now(), mine());
  const reviewCard = () => due.items.length && card('↻ Review queue',
    `${plural(due.due, 'move')} across ${plural(due.items.length, 'variation')} · ${plural(due.openings, 'opening')}`,
    () => openReview('picker'), 'review');
  if (last) {
    const h = history[0];
    const what = h.name === last.name ? '' : `${d.shortName(h.name, last.name)} · `;
    sec.classList.add('resume');
    sec.append(card(`▶ Continue: ${last.name}`, `${what}${h.fill ? `${Math.round(h.fill * 100)}% mastered` : 'walked through once'} · as ${Cap(h.side)}`,
      () => startDrill(last, h.side), 'go'));
    if (due.items.length) sec.append(reviewCard());
  } else {
    sec.innerHTML = '<h2>New here? Start with one of these</h2>';
    sec.append(...STARTERS.map((x) => {
      const g = groups.find((y) => y.name === x.name);
      return g && card(x.name, x.line, () => startDrill(g.root, x.color));
    }).filter(Boolean));
    if (due.items.length) sec.append(reviewCard());
    sec.append(Object.assign(document.createElement('p'), { className: 'muted small',
      textContent: 'Or pick any opening below. Tap the i beside a name to read about it first.' }));
  }
  return sec;
}

/** Set the hint under the search box, adding the "Play as" note when a side is forced. */
function setListHint(text) {
  let t = text;
  if (sidePref !== 'auto') {
    const other = sidePref === 'white' ? 'Black' : 'White';
    t += `${t ? ' ' : ''}Playing ${Cap(sidePref)} in every opening: rows marked "you face it" are ${other}'s`
      + ` openings, so the app plays them and you learn ${Cap(sidePref)}'s replies.`;
  }
  $('hint').textContent = t.trim();
  $('hint').hidden = !$('hint').textContent; // no empty gap under the search box
}

/** Search by moves (e.g. "1.e4 c5 2.Nf3"): the opening reached here and the named lines below it. */
const MAX_MOVE_VARIATIONS = 10;
function renderMoveResults(found) {
  if (!found) {
    $('openings').replaceChildren();
    return setListHint('No book line starts with these moves.');
  }
  const named = found.named && openingByKey.get(d.keyOf(found.named.path));
  // A deeper node sometimes repeats the family's own name; the opening reached already stands for the family.
  const below = found.below.filter((o) => !named || o.name !== d.familyOf(named.name))
    .sort((a, b) => (d.nodeAt(book, b.path).g ?? 0) - (d.nodeAt(book, a.path).g ?? 0)); // most played first
  const rows = [];
  if (named) rows.push(openingRow(named, named.name, 'match'));
  for (const o of below.slice(0, MAX_MOVE_VARIATIONS)) {
    rows.push(openingRow(o, d.shortName(o.name, found.named?.name ?? o.name), 'variation'));
  }
  if (below.length > MAX_MOVE_VARIATIONS) {
    const more = document.createElement('li');
    more.className = 'variation muted more';
    more.textContent = `${below.length - MAX_MOVE_VARIATIONS} more. Add a move to narrow it down.`;
    rows.push(more);
  }
  let info = `Moves: ${d.formatLine(found.path)}`;
  if (named) info += named.path.length === found.path.length ? ` · ${named.name}` : ` · after ${named.name}`;
  else if (below.length) info += ` · ${plural(below.length, 'named opening')} below`;
  setListHint(info);
  if (rows.length) {
    const sec = document.createElement('section');
    sec.dataset.sec = 'moves';
    sec.className = 'move-search';
    const h = document.createElement('h3');
    h.textContent = 'Openings after these moves';
    const ul = document.createElement('ul');
    ul.append(...rows);
    sec.append(h, ul);
    $('openings').replaceChildren(sec);
  } else $('openings').replaceChildren();
}

/** Families in ECO sections; a search shows matching families, or the matching variations under their family. */
function renderList() {
  const rawQ = $('search').value.trim();
  const tokens = rawQ && search.parseMoves(rawQ);
  const found = tokens && search.searchByMoves(book, openings, tokens);
  if (found || tokens?.length > 1) return renderMoveResults(found); // one unknown move may be half an ECO code: "C5"
  const q = rawQ.toLowerCase();
  const hit = (o) => o.name.toLowerCase().includes(q) || o.eco.toLowerCase().startsWith(q);
  const sections = new Map();
  let families = 0, variations = 0;
  const named = (g) => !q || g.name.toLowerCase().includes(q);
  for (const g of [...groups].sort((a, b) => named(b) - named(a))) {
    const familyHit = !q || g.name.toLowerCase().includes(q) || hit(g.root);
    const vars = familyHit ? [] : g.variations.filter(hit);
    if (!familyHit && !vars.length) continue;
    families++;
    variations += vars.length;
    const rows = [openingRow(g.root, g.name)];
    for (const v of vars.slice(0, 5)) rows.push(openingRow(v, d.shortName(v.name, g.root.name), 'variation'));
    if (vars.length > 5) {
      const more = document.createElement('li');
      more.className = 'variation muted more';
      more.textContent = `${vars.length - 5} more matching variations. Refine the search or open ${g.name}.`;
      rows.push(more);
    }
    const letter = g.root.eco[0];
    if (!sections.has(letter)) sections.set(letter, []);
    sections.get(letter).push(...rows);
  }
  const trickRows = tricks.filter((t) => !q || t.name.toLowerCase().includes(q) || 'trick openings'.includes(q))
    .flatMap((t) => [openingRow(t.attack, t.attack.name), openingRow(t.defend, t.defend.name)]);
  const favRows = fav.favoriteKeys(favorites).map((k) => openingByKey.get(k)).filter((o) => o && (!q || hit(o)))
    .map((o) => openingRow(o, o.name));
  setListHint(!q ? ''
    : families ? `${families} famil${families === 1 ? 'y' : 'ies'}${variations ? `, ${variations} variation${variations === 1 ? '' : 's'}` : ''}`
      : trickRows.length ? `${trickRows.length / 2} trick opening${trickRows.length === 2 ? '' : 's'}` : 'No matches.');
  $('openings').replaceChildren(
    ...(q ? [] : [startEl()]),
    ...(favRows.length ? [favoritesEl(favRows, !!q)] : []),
    ...[...sections].map(([letter, rows]) => sectionEl(letter, rows, !!q)),
    ...(trickRows.length ? [sectionEl('T', trickRows, !!q)] : []),
  );
}

for (const r of document.querySelectorAll('input[name=side]')) {
  r.checked = r.value === sidePref;
  r.onchange = () => { sidePref = r.value; store.set('side', sidePref); touchSettings(); renderList(); };
}
$('search').oninput = () => { renderList(); window.scrollTo(0, 0); }; // results start at the top of the list
// Heights of the bars that stay put over the openings list, for its sticky offsets (see style.css).
const barSizes = new ResizeObserver(() => {
  document.documentElement.style.setProperty('--topbar-h', `${document.querySelector('.topbar').offsetHeight}px`);
  document.documentElement.style.setProperty('--head-h', `${document.querySelector('.picker-head').offsetHeight}px`);
});
barSizes.observe(document.querySelector('.picker-head'));
barSizes.observe(document.querySelector('.topbar'));

$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(fav.makeBackup(progress, favorites))], { type: 'application/json' }));
  a.download = `chesspuppy-progress-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};
$('import-btn').onclick = () => $('import').click();
$('menu-tour').onclick = () => {
  $('menu').hidePopover();
  tourDrill = false;
  goTo(0);
};
$('menu-backup').onclick = () => { $('menu').hidePopover(); openAccount(); };
$('import').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = fav.parseBackup(JSON.parse(await file.text()));
    const nFavs = data.favorites ? fav.favoriteKeys(data.favorites).length : 0;
    const favNote = nFavs ? ` and add its ${nFavs} favorite${nFavs === 1 ? '' : 's'}` : '';
    if (!confirm(`Replace current progress with ${Object.keys(data.progress).length} positions${favNote} from ${file.name}?`)) return;
    progress = data.progress;
    if (data.favorites) { favorites = fav.mergeFavorites(favorites, data.favorites); store.set('favorites', JSON.stringify(favorites)); }
    save();
    renderList();
  } catch (err) {
    alert(`Import failed: ${err.message}`);
  }
};

// ---------- Drill ----------

// A fresh board per drill, created once the drill page is visible and facing the right side.
// Rebuilding a live board (redrawAll, or an orientation flip) lets a redraw queued before the
// rebuild mark the new arrows as drawn, so the first hint never appeared.
let cg;
function makeBoard() {
  cg?.destroy();
  cg = Chessground($('board'), {
    orientation: side,
    animation: { duration: 250 },
    premovable: { enabled: false },
    movable: { free: false, showDests: true, events: { after: onUserMove } },
  });
}
let root, opening, chess, path, missed, hinted, lastMove; // root: picked opening; opening: focused variation
let pendingMove; // timer for the opponent's delayed reply
let replay = []; // opponent moves to repeat after "Start over"
let announce = ''; // the opponent's last move in words, e.g. "Black played 2... Nc6.", for the status (read by screen readers)
let played = new Set(); // variations started this drill session, by key
let review = null; // due review session: { items, i, from } (see openReview)
let target; // the variation this run heads for, { name, eco, path }; its path always extends `path`
const DEVIATION_CHANCE = 0.35; // per opponent move that has other book replies

// Saved as 'surprises' before the setting was renamed: read that if there's no new value yet.
$('deviations').checked = (store.get('deviations') ?? store.get('surprises')) === 'on';
$('alternatives').checked = store.get('alternatives') === 'on';
// Board labels: on unless turned off; drawn by chessground, placed outside the board by style.css.
const applyCoords = () => document.querySelector('.board-wrap').classList.toggle('coords', $('coords').checked);
$('coords').checked = store.get('coords') !== 'off';
applyCoords();
$('coords').onchange = () => { store.set('coords', $('coords').checked ? 'on' : 'off'); applyCoords(); touchSettings(); };
/** Whether variations named after the user's own alternative book moves are drilled (see d.bookMoves). */
const mine = () => $('alternatives').checked;
$('alternatives').onchange = () => {
  store.set('alternatives', mine() ? 'on' : 'off');
  touchSettings();
  if (chess && !$('drill').hidden) newLine(false, review && review.items[review.i].pick); // a drill on screen starts over with the new variation list
  if (!$('picker').hidden) renderList(); // variation counts change
};
$('deviations').onchange = () => { store.set('deviations', $('deviations').checked ? 'on' : 'off'); touchSettings(); };

$('hints').checked = store.get('hints') === 'on';
$('hint-btn').hidden = $('hints').checked;
$('hints').onchange = () => {
  store.set('hints', $('hints').checked ? 'on' : 'off');
  touchSettings();
  $('hint-btn').hidden = $('hints').checked;
  if (view !== null) showPly(view);
  else if (chess && d.sideToMove(path) === side && !missed) showHint();
};
$('hint-btn').onclick = () => showHint(true);

/** Show the book moves as arrows before the user moves: always with the setting on, once with the button. */
/** Typed moves (SAN like Nf3, or squares like g1f3): for keyboard and screen reader players, same checks as a drag. */
$('move-form').onsubmit = (e) => {
  e.preventDefault();
  const input = $('move-input');
  const text = input.value.trim();
  if (!text) return;
  if (view !== null) showPly(path.length); // reviewing: back to the current position to play
  if (cg.state.movable.color !== side) {
    if ($('status').className !== 'end') return setStatus("It isn't your move right now.", 'bad');
    const done = statusText(); // variation over: keep its summary, and have it read again
    setStatus('', 'end');
    return setTimeout(() => setStatus(done, 'end'), 50);
  }
  const sq = text.match(/^([a-h][1-8])\s*[-x]?\s*([a-h][1-8])\s*=?[qrbn]?$/i);
  let m = null;
  try {
    m = new Chess(chess.fen()).move(sq ? { from: sq[1].toLowerCase(), to: sq[2].toLowerCase(), promotion: 'q' } : text);
  } catch { /* not a legal move: chess.js throws */ }
  if (!m) return setStatus(`${text} isn't a legal move here. Type a move like Nf3, e4 or g1f3.`, 'bad');
  input.value = '';
  onUserMove(m.from, m.to);
};

/** Short tones for moves and answers, made with Web Audio (no files); off with the "Sounds" setting. */
let audio;
function sound(kind) {
  if (!$('sounds').checked) return;
  try {
    audio ??= new AudioContext();
    const notes = { move: [[220, 0.05]], capture: [[180, 0.05], [140, 0.06]], good: [[660, 0.07], [880, 0.1]], bad: [[200, 0.12], [150, 0.16]] }[kind];
    let t = audio.currentTime;
    for (const [hz, len] of notes) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = kind === 'bad' ? 'sawtooth' : kind === 'good' ? 'sine' : 'triangle';
      o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(kind === 'bad' ? 0.06 : 0.15, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + len + 0.02);
      t += len * 0.8;
    }
  } catch { /* no audio here: play on silently */ }
}
$('sounds').checked = store.get('sounds') !== 'off';
$('sounds').onchange = () => { store.set('sounds', $('sounds').checked ? 'on' : 'off'); touchSettings(); if ($('sounds').checked) sound('good'); };

/** Why `san` is played from `at`: a trick opening's own note for that move, or the general explanation. */
const whyMove = (at, san, pos = chess) => notes.noteText(d.nodeAt(tree, [...at, san])?.x) || explainMove(pos, san);
/** Board marks of the last move's note: green if it was your move, red if the opponent's. */
const lastNoteShapes = () => (path.length
  ? notes.noteShapes(d.nodeAt(tree, path).x, d.sideToMove(path.slice(0, -1)) === side) : []);

function showHint(force = false) {
  const on = (force || $('hints').checked) && !!d.nodeAt(tree, path).c;
  if (on) hinted = true;
  const moves = on ? (path.length < target.path.length ? [target.path[path.length]] : allowedMoves()) : [];
  const hintMarks = moves.length === 1 ? notes.noteShapes(d.nodeAt(tree, [...path, moves[0]]).x, true) : [];
  cg.setAutoShapes([...lastNoteShapes(), ...(on ? [...hintMarks, ...arrowsFor(moves)] : [])]);
  const why = moves.length === 1 ? whyMove(path, moves[0]) : '';
  $('hint-text').textContent = !on ? ''
    : `Hint: ${labelMoves(moves)}${why ? `. ${why}` : ''}`;
}

function show(view) {
  for (const v of ['picker', 'progress', 'review-page', 'drill', 'account-page']) $(v).hidden = view !== v;
  // Screen readers stay on the button that was pressed (now hidden): take them to the new view's heading.
  const h = $(view).querySelector('h1, h2');
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
  if (stop !== null && stopAt(stop).view !== view) endTour(); // left the tour's screen, e.g. by picking an opening
}

function startDrill(o, color, pick = null, keepReview = false) {
  if (!keepReview) review = null;
  $('back').textContent = review ? '← Review queue' : '← Openings';
  root = opening = o;
  tree = o.tree ?? book;
  played = new Set();
  side = color;
  show('drill');
  makeBoard();
  $('subtitle').textContent = subtitleText(o.eco);
  $('title').textContent = o.name;
  const about = ABOUT[d.groupOf(o.name)];
  $('about').hidden = !about;
  $('about').open = false;
  $('about-name').textContent = d.groupOf(o.name);
  $('about-text').textContent = about ?? '';
  showVarAbout(o, $('about-var'));
  // book drills wait for the notes of every opening their lines pass through (usually cached or a few KB); tricks carry theirs
  const families = tree !== book ? [] : [d.groupOf(o.name), ...d.groupsAlong(book, d.variationsIn(book, o.path, color, mine()).map((v) => v.path))];
  Promise.resolve(tree !== book ? null : Promise.all(['common', ...new Set(families)].map((f) => loadNotes(f)))).then(() => {
    if (root === o && side === color) newLine(false, pick);
  });
}

/** Under the title: where the moves stand now (when that has its own name), and which side you play. */
function subtitleText(eco, name = '') {
  if (root.role) return `Trick opening · you ${root.role === 'attack' ? 'set the trap' : 'defend'} as ${Cap(side)}`;
  const now = name && name !== root.name ? `Now: ${d.shortName(name, root.name)} (${eco}) · ` : `${eco} · `;
  return facing(root.name, side)
    ? `${now}you play ${Cap(side)} against the ${d.familyOf(root.name)}`
    : `${now}you play ${Cap(side)}`;
}

/**
 * The variation to head for from `from` (see d.pickTarget), preferring ones not yet played this
 * session: hinted answers aren't graded, so with hints on the same one would otherwise come up every time.
 */
function chooseTarget(from) {
  const listed = d.drillOrder(tree, from, side, mine());
  // Carry on from the current variation: among equals, pickTarget takes the first, so start the list after it.
  const at = target ? listed.findIndex((x) => d.keyOf(x.path) === d.keyOf(target.path)) : -1;
  const all = [...listed.slice(at + 1), ...listed.slice(0, at + 1)];
  const fresh = all.filter((x) => !played.has(d.keyOf(x.path)));
  if (!fresh.length) played.clear(); // all played: start another round
  const v = d.pickTarget(tree, fresh.length ? fresh : all, side, P(), Date.now(), undefined,
    d.ownPositions(tree, listed, side));
  if (v) { played.add(d.keyOf(v.path)); return v; }
  const p = [...from];
  for (let n = d.nodeAt(tree, p); n.c; n = n.c[p.at(-1)]) p.push(Object.keys(n.c)[0]);
  return { name: d.nameAt(tree, p).name || opening.name, eco: '', path: p };
}

/**
 * Start the next variation (or `pick`, one chosen in the panel), or with `again` replay the current run: the
 * opponent repeats its moves.
 */
let celebrated = false; // this run's end was celebrated already (step can run again at the end)
let runCounted = false; // this run's first move was counted already (see countEvent)
let runStart = null; // { key, fill }: the target's mastery when the run began, for the change shown at the end
/** The review queue: what's due, by opening, everything ticked. With nothing due, back to where it was opened. */
function openReview(from) {
  review = null;
  const { items, due } = d.dueReview(book, groups, progress, Date.now(), mine());
  const leave = () => { if (from === 'progress') { renderProgress(); show('progress'); } else { show('picker'); renderList(); } };
  if (!items.length) return leave();
  $('review-back').textContent = from === 'progress' ? '← Your progress' : '← Openings';
  $('review-back').onclick = leave;
  $('review-count').textContent = `${plural(due, 'move')} to review across ${plural(items.length, 'variation')}.`;
  const checkbox = (label, text, sub) => {
    label.innerHTML = '<input type="checkbox" checked><span><strong></strong><small class="muted"></small></span>';
    label.className = 'toggle';
    label.querySelector('strong').textContent = text;
    label.querySelector('small').textContent = sub;
    return label.firstChild;
  };
  const boxes = new Map(); // item -> its checkbox
  const updates = [];
  const update = () => {
    const n = items.filter((i) => boxes.get(i).checked).length;
    for (const f of updates) f();
    $('review-start').disabled = !n;
    $('review-start').textContent = n ? `Start review (${plural(n, 'variation')})` : 'Pick something to review';
    $('review-all').textContent = n === items.length ? 'Select none' : 'Select all';
  };
  const byOpening = new Map();
  for (const i of items) {
    const k = `${i.opening.name} ${i.side}`;
    byOpening.set(k, [...(byOpening.get(k) ?? []), i]);
  }
  const total = (list) => list.reduce((n, i) => n + i.due.length, 0);
  $('review-list').replaceChildren(...[...byOpening.values()].sort((a, b) => total(b) - total(a)).map((list) => {
    const { opening: o, side: color } = list[0];
    const li = document.createElement('li');
    const head = li.appendChild(document.createElement('label'));
    const all = checkbox(head, o.name, `as ${Cap(color)} · ${plural(total(list), 'move')} to review`);
    all.onchange = () => { for (const i of list) boxes.get(i).checked = all.checked; update(); };
    const ul = li.appendChild(document.createElement('ul'));
    for (const i of list) {
      const row = ul.appendChild(document.createElement('li')).appendChild(document.createElement('label'));
      // Which moves, by number only: naming them would give away the answers.
      const nums = i.due.map((k) => Math.floor(d.pathOf(k).length / 2) + 1);
      const box = checkbox(row, i.pick.name === o.name ? 'Main line' : d.shortName(i.pick.name, o.name),
        `${nums.length === 1 ? 'move' : 'moves'} ${nums.join(', ')}`);
      box.onchange = update;
      boxes.set(i, box);
    }
    updates.push(() => {
      const n = list.filter((i) => boxes.get(i).checked).length;
      all.checked = n === list.length;
      all.indeterminate = n > 0 && n < list.length;
    });
    return li;
  }));
  $('review-all').onclick = () => {
    const on = items.some((i) => !boxes.get(i).checked);
    for (const b of boxes.values()) b.checked = on;
    update();
  };
  $('review-start').onclick = () => {
    review = { items: [...byOpening.values()].flat().filter((i) => boxes.get(i).checked), i: 0, from };
    startReviewItem();
  };
  update();
  show('review-page');
  window.scrollTo(0, 0);
}
function startReviewItem() {
  const item = review.items[review.i];
  startDrill(item.opening.root, item.side, item.pick, true);
}
function nextVariation() {
  if (!review) return newLine();
  if (review.i + 1 < review.items.length) { review.i++; return startReviewItem(); }
  openReview(review.from); // what's still due, if anything
}
/** Label for the "Next" button: walks the review's due variations, or the opening's variations. */
function nextLabel() {
  if (review) {
    const left = review.items.length - review.i - 1;
    return left ? `Next in queue (${left} left)` : 'Finish review';
  }
  return singleLine() ? 'Drill again' : 'Next variation';
}
/** Whether this run can be repeated with a button (single-variation openings use "Next" for that instead). */
const canRepeat = () => !singleLine() || !!review;
function newLine(again = false, pick = null) {
  hideCelebration();
  celebrated = false;
  runCounted = false;
  replay = again ? path : [];
  if (pick) played.add(d.keyOf(pick.path));
  if (!again) target = pick ? { name: pick.name, eco: pick.eco, path: pick.path } : chooseTarget(opening.path);
  runStart = { key: d.keyOf(target.path), fill: ownMastery(target.path, Date.now()).fill };
  clearTimeout(pendingMove); // a reply queued for the previous run must not land on this one
  pendingPlay = null;
  view = null;
  live = null;
  chess = new Chess();
  path = [];
  lastMove = undefined;
  cg.setAutoShapes([]);
  setStatus('');
  announce = '';
  $('moves').textContent = '';
  $('hint-text').textContent = '';
  $('next').textContent = nextLabel();
  $('next').classList.remove('go');
  $('restart').hidden = !canRepeat(); // "Drill again" already repeats a single-variation opening
  step();
}

/** Only one variation to drill here, so every run plays the same moves. */
const singleLine = () => d.variationsIn(tree, opening.path, side, mine()).length <= 1;
const pct = (f) => `${Math.round(f * 100)}%`;
/** "7... Nd4": the move asked at the weak position `key` of a variation (see d.mastery), or null. */
const weakMove = (vpath, key) => {
  const n = d.pathOf(key).length;
  return n < vpath.length ? d.formatLine(vpath.slice(0, n + 1), n) : 'your last reply';
};
/** A variation's gauge, in words: "new", or "42% mastered, due for review, last missed 7... Nd4". */
function masteryText(vpath, vs, m) {
  if (vs.state === 'new') return 'new';
  return [`${pct(m.fill)} mastered`, vs.state === 'review' && 'due for review',
    m.weak && `last missed ${weakMove(vpath, m.weak)}`].filter(Boolean).join(', ');
}

/** Book moves with where each leads, e.g. "Ng5 (Knight Attack) · d4 (Open Variation)". */
function labelMoves(sans) {
  if (tree.k) return sans.join(' · '); // a trick names only its lines' ends: the nearest one says little mid-line
  const here = d.nameAt(tree, path).name;
  return sans.map((san) => {
    const next = d.nearestName(d.nodeAt(tree, [...path, san]));
    return next && next.name !== here ? `${san} (${d.shortName(next.name, here)})` : san;
  }).join(' · ');
}

/**
 * Variations panel: every variation of the opening, always in the same order, colored by state. Ones the moves
 * played so far have left behind are faded. Rows drill that variation.
 */
function renderLines() {
  const now = Date.now();
  const focusKey = d.keyOf(opening.path);
  const vars = d.variationsIn(tree, opening.path, side, mine());
  const listed = new Set(vars.map((v) => d.keyOf(v.path)));
  const own = d.ownPositions(tree, vars, side);
  const from = opening.path;
  const context = d.nameAt(tree, from).name;
  const onLine = (p) => p.slice(0, path.length).every((m, i) => path[i] === m) && path.slice(0, p.length).every((m, i) => p[i] === m);
  const row = (item, label, movesFrom) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'row';
    btn.classList.toggle('selected', d.keyOf(item.path) === focusKey);
    btn.classList.toggle('target', d.keyOf(item.path) === d.keyOf(target.path));
    btn.classList.toggle('gone', item !== root && !onLine(item.path));
    const vs = d.variationState(tree, item.path, side, P(), now, own.get(d.keyOf(item.path)));
    const m = d.mastery(tree, item.path, side, P(), now, own.get(d.keyOf(item.path)));
    btn.innerHTML = '<span><span class="nm"></span> <span class="mv"></span></span><span class="cnt"></span>';
    btn.querySelector('.nm').textContent = label;
    btn.querySelector('.mv').textContent = movesFrom === null ? '' : d.formatLine(item.path, movesFrom);
    const shown = vs.total && listed.has(d.keyOf(item.path)); // parents of longer variations are covered by them
    const cnt = btn.querySelector('.cnt');
    cnt.setAttribute('aria-hidden', 'true');
    if (shown && vs.state === 'new') {
      cnt.textContent = '○ new';
      btn.classList.add('st-new');
    } else if (shown) {
      // Gauge: how well the line is known (see d.mastery), with a due marker and a mark for a move missed last time.
      cnt.innerHTML = '<span class="gauge"><span></span></span><span class="pc"></span>';
      cnt.querySelector('.gauge > span').style.width = pct(m.fill);
      cnt.querySelector('.pc').textContent = `${pct(m.fill)}${m.weak ? ' !' : ''}${vs.state === 'review' ? ' ↻' : ''}`;
      btn.classList.add(vs.state === 'review' ? 'st-review' : m.weak ? 'st-weak' : 'st-started');
    }
    const text = shown && masteryText(item.path, vs, m);
    if (text) btn.title = text;
    const said = [text, btn.classList.contains('target') && 'drilling now'].filter(Boolean);
    if (said.length) btn.querySelector('.nm').after(Object.assign(document.createElement('span'),
      { className: 'sr-only', textContent: ` (${said.join(', ')})` }));
    // Drill this variation now; "Next variation" then carries on through the whole opening.
    btn.onclick = () => { review = null; $('back').textContent = '← Openings'; opening = root; newLine(false, item === root ? null : item); };
    return btn;
  };
  const build = (item, movesFrom) => {
    const label = d.shortName(item.name, context);
    if (!item.kids.length) {
      const div = document.createElement('div');
      div.className = 'leaf';
      div.append(row(item, label, movesFrom));
      return div;
    }
    const wrap = document.createElement('div');
    const head = document.createElement('div');
    head.className = 'branch';
    const fold = document.createElement('button');
    fold.type = 'button';
    fold.className = 'fold';
    fold.tabIndex = -1; // the name next to it does the same, and is the one announced
    fold.setAttribute('aria-hidden', 'true');
    const name = row(item, label, movesFrom);
    name.setAttribute('aria-expanded', 'false');
    name.querySelector('.nm').after(Object.assign(document.createElement('span'),
      { className: 'sr-only', textContent: ` (${item.kids.length} variations)` }));
    const kids = document.createElement('div');
    kids.className = 'kids';
    kids.hidden = true;
    fold.onclick = () => {
      kids.hidden = !kids.hidden;
      fold.setAttribute('aria-expanded', String(!kids.hidden)); // drives the ▸/▾
      name.setAttribute('aria-expanded', String(!kids.hidden));
      if (!kids.hidden && !kids.childElementCount) kids.append(...item.kids.map((k) => build(k, k.from ?? item.path.length)));
    };
    name.onclick = fold.onclick; // a group's name opens and closes it, like "About"
    head.append(fold, name);
    wrap.append(head, kids);
    // The variation being drilled is never hidden in a closed group.
    if (target.path.length > item.path.length && item.path.every((m, i) => target.path[i] === m)) fold.onclick();
    return wrap;
  };
  const ahead = d.variationTree(tree, from, side, mine()).kids;
  const all = document.createElement('div');
  all.className = 'leaf';
  all.append(row(root, `All of ${root.name}`, null));
  const note = document.createElement('p');
  note.className = 'muted small';
  const count = (items) => items.reduce((n, k) => n + (k.kids.length ? count(k.kids) : 1), 0);
  const n = count(ahead);
  note.textContent = n ? `${n} variation${n === 1 ? '' : 's'}:` : 'No named variations here.';
  $('lines').replaceChildren(all, note, ...ahead.map((k) => build(k, from.length)));
  const cur = $('lines').querySelector('.row.target'); // scroll the panel, not the page, to it
  $('lines').scrollTop = cur ? cur.getBoundingClientRect().top - $('lines').getBoundingClientRect().top - 40 : 0;
}

/**
 * The status under the board. `text` is plain lines (kept whole in data-text, read back by statusText);
 * each line becomes its own element so the result, the opponent's move and "Your move." stand apart.
 */
function setStatus(text, cls = '') {
  const el = $('status');
  el.dataset.text = text;
  el.className = cls;
  let opp = false; // the line after "Black played ..." is that move's note
  let head = !cls || cls === 'review'; // the first line of your own (result, deviation, end) is the headline
  el.replaceChildren(...text.split('\n').filter((l, i, all) => l || i < all.length - 1).map((line) => {
    const div = document.createElement('div');
    div.textContent = line;
    const kind = /^(White|Black) played /.test(line) ? 'opp-move'
      : line === 'Your move.' ? 'prompt'
      : opp ? 'opp-note'
      : !head ? 'head' : '';
    if (kind === 'head') head = true;
    opp = kind === 'opp-move';
    if (kind) div.className = kind;
    return div;
  }));
}
const statusText = () => $('status').dataset.text ?? '';

function render(userTurn) {
  const dests = new Map();
  if (userTurn) for (const m of chess.moves({ verbose: true })) {
    dests.set(m.from, [...(dests.get(m.from) ?? []), m.to]);
  }
  cg.set({
    fen: chess.fen(),
    orientation: side,
    turnColor: d.sideToMove(path),
    lastMove,
    check: chess.inCheck(),
    movable: { color: userTurn ? side : undefined, dests },
  });
  // The board is drawn for sighted players; screen readers get the position as words.
  $('board').setAttribute('aria-label', `Chessboard, ${side === 'white' ? 'White' : 'Black'} at the bottom. `
    + `${path.length ? `Moves: ${d.formatLine(path)}.` : 'Starting position.'} ${Cap(d.sideToMove(path))} to move.`);
  renderLines();
  const { name, eco } = d.nameAt(tree, path);
  $('title').textContent = root.name;
  renderDrillStar();
  updateNav();
  $('subtitle').textContent = subtitleText(eco || root.eco, name);
  const goal = `Goal: ${target.name === root.name ? target.name : d.shortName(target.name, root.name)}`;
  $('target').textContent = review ? `Review ${review.i + 1} of ${review.items.length} · ${goal}` : goal;
  $('due').textContent = varSummary(d.variationsIn(tree, opening.path, side, mine()), side).replace(/^ · /, `${opening.name}: `);
}

/** Star beside the drill title: favorites the opening or variation being drilled. */
function renderDrillStar() {
  const slot = $('drill-star');
  slot.replaceChildren(...(openingByKey.has(opening.key ?? d.keyOf(opening.path)) ? [starButton(opening, renderDrillStar)] : []));
}

const inTrunk = () => path.length < opening.path.length;

/** Book moves allowed here: the opening's own move while still reaching it, then any book move. */
function allowedMoves() {
  if (inTrunk()) return [opening.path[path.length]];
  return d.bookMoves(d.nodeAt(tree, path), path, side, mine());
}

function step() {
  const node = d.nodeAt(tree, path);
  const userTurn = d.sideToMove(path) === side;
  // Done at the variation's end, after your reply if it ends on the opponent's move and the book has one.
  if (!node.c || path.length > target.path.length || (path.length === target.path.length && !userTurn)) {
    render(false);
    $('hint-btn').disabled = true;
    $('moves').textContent = '';
    $('hint-text').textContent = '';
    $('next').classList.add('go');
    const deviation = $('status').className === 'deviation' ? `${statusText().split('\n')[0]}\n`
      : announce ? `${announce.trimEnd()}\n`
      : d.sideToMove(path) !== side && node.x ? `${path.at(-1)} ✓ ${notes.noteText(node.x)}\n` : ''; // your last move's note
    announce = '';
    cg.setAutoShapes(lastNoteShapes());
    const m = ownMastery(target.path, Date.now());
    m.weak = d.mastery(tree, target.path, side, P(), Date.now()).weak; // any move missed this run, shared or not
    const change = runStart?.key === d.keyOf(target.path) ? Math.round((m.fill - runStart.fill) * 100) : 0;
    const how = !m.fill ? 'Walkthrough done. Play it again without hints to start building mastery.'
      : `Mastery ${pct(m.fill)}${change > 0 ? ` (+${change})` : change < 0 ? ` (${change})` : ''}.`
      + `${m.weak ? ` Watch ${weakMove(target.path, m.weak)}: you missed it.` : ''}`;
    if (!celebrated) {
      celebrated = true;
      const key = tree.k ? `${tree.k} ${d.keyOf(target.path)}` : d.keyOf(target.path);
      if (stop === null) { // the tour's board is a demo
        history = hist.addRun(history, { id: `${side} ${key}`, t: Date.now(), name: target.name, side, key,
          root: root.key ?? d.keyOf(root.path), fill: Math.round(m.fill * 100) / 100, weak: !!m.weak });
        store.set('history', JSON.stringify(history));
        scheduleSync();
        countEvent('drill_finish');
      }
      const title = review && review.i + 1 === review.items.length ? 'Review complete! 🎉'
        : m.fill ? 'Variation complete! 🎉' : 'Walkthrough complete! 🎉';
      celebrate(title, `${target.name}\n${how.replace(/^Walkthrough done\. /, '')}`);
    }
    const tips = review
      ? review.i + 1 < review.items.length
        ? '"Next in queue" moves on; "Start over" repeats this one.'
        : '"Finish review" ends the review; "Start over" repeats this one.'
      : singleLine()
        ? 'It\'s the only variation here: "Drill again" repeats it.'
        : '"Next variation" moves on; "Start over" repeats this one.';
    return setStatus(`${deviation}End of variation: ${target.name}\n${how}\n${tips}`, 'end');
  }
  render(userTurn);
  $('hint-btn').disabled = !userTurn;
  if (userTurn) {
    missed = false;
    hinted = false;
    // First time through a variation (not every move of it played yet): hints on, with the moves explained.
    // The tour shows them too: it talks about them.
    // A review hints only the moves never played: a hinted move isn't graded, so a due one would stay due.
    const fresh = stop !== null || !$('hints').checked && (review ? !P()[d.keyOf(path)]
      : !d.variationState(tree, target.path, side, P(), Date.now()).learned);
    // Keep a deviation callout; otherwise say what the opponent played (after "Nf3 ✓" if that's showing).
    if ($('status').className !== 'deviation') {
      const ok = $('status').className === 'good' ? `${statusText()}\n` : '';
      setStatus(`${ok}${announce ? `${announce}${announce.endsWith('\n') ? '' : '\n'}` : ''}Your move.`, ok ? 'good' : '');
    }
    announce = '';
    return showHint(fresh);
  }
  const planned = target.path[path.length];
  const san = d.keyOf(replay.slice(0, path.length)) === d.keyOf(path) && replay[path.length]
    || (!review && !inTrunk() && $('deviations').checked // a deviation would leave the due moves behind
      && d.deviationMove(node, path, planned, side, P(), Date.now(), DEVIATION_CHANCE))
    || planned;
  pendingPlay = () => { pendingPlay = null; play(san, planned); };
  pendingMove = setTimeout(pendingPlay, 450);
  updateNav();
}

/** Opponent's move. If it leaves the planned variation, head for one in the new branch and say so. */
function play(san, planned = san) {
  const m = chess.move(san);
  sound(m.captured ? 'capture' : 'move');
  lastMove = [m.from, m.to];
  path.push(san);
  if (san !== planned) {
    const was = target.name;
    target = chooseTarget(path);
    const moveText = (x) => d.formatLine([...path.slice(0, -1), x], path.length - 1);
    setStatus(`Deviation! ${moveText(san)} instead of ${moveText(planned)}.\n`
      + `That leaves ${was} and heads for ${target.name}.\n`
      + 'Before you reply, ask what it changed: a threat, a loose piece, a free move?', 'deviation');
  } else {
    const note = notes.noteText(d.nodeAt(tree, path).x); // written notes explain the opponent's moves too
    announce = `${Cap(d.sideToMove(path.slice(0, -1)))} played ${d.formatLine(path, path.length - 1)}.${note ? `\n${note}\n` : ''}`;
  }
  step();
}

function arrowsFor(sans, pos = chess) {
  const legal = pos.moves({ verbose: true });
  return sans.map((san) => {
    const m = legal.find((x) => x.san === san);
    return { orig: m.from, dest: m.to, brush: 'green' };
  });
}

/** Save a position's new grade, unless it was played in the tour: that board is a demo. */
function record(key, entry) {
  if (stop !== null) return;
  P()[key] = entry;
  save();
}

function onUserMove(orig, dest) {
  const m = chess.move({ from: orig, to: dest, promotion: 'q' });
  const allowed = allowedMoves();
  if (allowed.includes(m.san)) {
    const key = d.keyOf(path);
    countMove();
    if (!hinted && !missed) { // a retry after a miss was graded already, with the miss
      record(key, d.grade(P()[key], true, Date.now()));
    } else if (!P()[key]) { // a hinted answer isn't recall: just note the move as seen ("Learned")
      record(key, d.seenWithHint(P()[key], Date.now()));
    } else save(); // nothing new for the position, but today's move count changed
    const others = inTrunk() ? [] : allowed.filter((s) => s !== m.san);
    $('moves').textContent = others.length ? `Also book here: ${labelMoves(others)}` : '';
    chess.undo(); // explain from the position the move was played in
    const why = !hinted || given ? whyMove(path, m.san) : ''; // a shown move was explained already
    chess.move(m.san);
    if (!hinted && !missed) inRow++;
    const row = !hinted && !missed && inRow >= 3 ? ` · ${inRow} in a row` : '';
    sound(given ? 'move' : 'good');
    setStatus(`${given ? `${m.san}` : missed ? `${m.san} — correct on retry.` : `✓ ${m.san}${row}`}${why ? `\n${why}` : ''}`, 'good');
    given = false;
    $('hint-text').textContent = '';
    lastMove = [m.from, m.to];
    path.push(m.san);
    cg.setAutoShapes(lastNoteShapes());
    if (path.length <= target.path.length && m.san !== target.path[path.length - 1]) {
      target = chooseTarget(path);
      $('moves').textContent += `${$('moves').textContent ? ' · ' : ''}Now heading for ${target.name}.`;
    }
    step();
    if (STOPS[stop]?.play) goTo(stop + 1);
    return;
  }
  chess.undo();
  // Any other move is a miss, even one that's book in another line: it isn't the one being practiced.
  const key = d.keyOf(path);
  countMove();
  if (!missed) record(key, d.grade(P()[key], false, Date.now())); // one miss per move, however many tries
  missed = true;
  inRow = 0;
  save();
  sound('bad');
  const wrap = document.querySelector('.board-wrap');
  wrap.classList.remove('shake');
  void wrap.offsetWidth; // restart the animation on a second miss
  wrap.classList.add('shake');
  setStatus(`✗ ${m.san} isn't the move here. Try ${allowed.join(' or ')}.`, 'bad');
  $('moves').textContent = '';
  render(true);
  cg.setAutoShapes(arrowsFor(allowed));
}

/*
 * The tour: one speech bubble that walks through the site, opening each screen it talks about. A stop names its
 * view, what to outline (`ring`), and where the bubble goes (`at`: the first spot that fits, else the last; the welcome
 * has none and is a card mid-screen). The page is dimmed but for `lit`, or what's outlined.
 * On the board it sits over the title, so it never covers a square.
 */
const OVER_BOARD = [['#board', 'above']];
const STOPS = [
  { view: 'picker', at: [], next: 'Show me around',
    title: 'Welcome to ChessPuppy!', text: 'Learn chess openings by playing them. Take a quick tour, or skip it and pick an opening.' },
  { view: 'drill', play: true, lit: '.board-wrap', at: OVER_BOARD, // playing the move goes on to the next stop
    title: 'Follow the green arrow', text: 'Drag the piece, or tap it and then its new square.' },
  { view: 'drill', ring: '#status, .move-nav button', lit: '.board-wrap, #status', at: OVER_BOARD,
    title: 'Learn the reasons', text: 'Every move is explained. ◀ ▶ take you back for another look.' },
  { view: 'progress', ring: '#rank, #streak, #rank-btn', at: [['#rank', 'above']],
    title: 'Climb the ranks', text: 'Get moves right without hints to climb from Pawn to King. Play daily to build a streak.' },
  { menu: true, ring: '#menu, .menu-btn', at: [['#menu', 'above']],
    title: 'Settings', text: 'Keep hints on, turn sounds off, or take this tour again. It\'s all under ☰.' },
  { signIn: true, at: [['#sign-in-dialog', 'above']], next: 'Start playing',
    title: 'Keep your progress', text: 'Sign in for free to have it on every device, even if you clear this browser. '
      + 'Everything works without an account too.' },
];
const SIGNED_IN = { ring: '#nav-account', at: [['#nav-account', 'below']], next: 'Start playing',
  title: 'You\'re signed in', text: 'Your progress, favorites and settings follow you to every device where you sign in.' };
let stop = null; // the stop showing, or null when the tour isn't running
const stopAt = (n) => (STOPS[n]?.signIn && session ? SIGNED_IN : STOPS[n]);

/** Show stop `n`, opening its screen. */
function goTo(n) {
  stop = n;
  store.set('tour', 'done'); // offered once; the ☰ menu has it from then on
  const s = stopAt(n);
  const bubble = $('tour');
  closeForTour();
  if (s.view === 'picker' && $('picker').hidden) { show('picker'); renderList(); }
  if (s.view === 'progress') { renderProgress(); show('progress'); }
  if (s.view === 'drill' && $('drill').hidden) {
    if (tourDrill) show('drill'); // back to the line the tour began
    else startDrill(groups.find((g) => g.name === STARTERS[0].name).root, STARTERS[0].color);
  }
  if (s.view === 'drill') tourDrill = true;
  if (s.menu) { $('menu').popover = 'manual'; $('menu').showPopover(); } // 'auto' would close on a tap on the bubble
  if (s.signIn) {
    openSignIn();
    signInDialog.append(bubble); // a modal dialog blocks everything outside it
  }
  $('tour-title').textContent = s.title;
  $('tour-text').textContent = s.text;
  $('tour-count').textContent = `${n + 1} of ${STOPS.length}`;
  $('tour-back').hidden = !n;
  $('tour-skip').hidden = n === STOPS.length - 1;
  $('tour-next').textContent = s.next ?? 'Next';
  if (s.ring) for (const el of document.querySelectorAll(s.ring)) el.dataset.tour = '';
  bubble.showPopover();
  if (s.view) window.scrollTo(0, 0);
  const at = s.at.length && document.querySelector(s.at[0][0]);
  if (at && s.view && at.getBoundingClientRect().top > innerHeight * 0.6) at.scrollIntoView({ block: 'center' });
  for (const [sel] of s.at) tourSizes.observe(document.querySelector(sel));
  for (const el of litNow()) tourSizes.observe(el);
  placeTour();
  $('tour-next').focus({ preventScroll: true });
}
/** Put away what the last stop opened. */
function closeForTour() {
  const bubble = $('tour');
  if (bubble.matches(':popover-open')) bubble.hidePopover();
  document.body.append(bubble);
  tourSizes.disconnect();
  for (const el of document.querySelectorAll('[data-tour]')) delete el.dataset.tour;
  if ($('menu').popover === 'manual') { $('menu').hidePopover(); $('menu').popover = 'auto'; }
  if (signInDialog.open) signInDialog.close();
}
function endTour() {
  stop = null;
  closeForTour();
}
/** Finished or skipped: back to the openings list. */
function leaveTour() {
  endTour();
  show('picker');
  renderList();
  window.scrollTo(0, 0);
}
const litNow = () => { const s = stopAt(stop), lit = s.lit ?? s.ring; return lit ? [...document.querySelectorAll(lit)] : []; };
function placeTour() {
  if (stop === null) return;
  const bubble = $('tour');
  // The dimming is the bubble's ::backdrop, with a hole cut around each thing the stop is about.
  bubble.style.setProperty('--holes', `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z${litNow().map((el) => {
    const r = el.getBoundingClientRect(), pad = 6;
    return `M${r.left - pad} ${r.top - pad}H${r.right + pad}V${r.bottom + pad}H${r.left - pad}Z`;
  }).join('')}")`);
  if (!stopAt(stop).at.length) {
    bubble.style.top = bubble.style.left = '';
    bubble.dataset.side = 'center';
    return;
  }
  const w = bubble.offsetWidth, h = bubble.offsetHeight, gap = 12, edge = 8;
  let box, side, top;
  for (const [sel, where] of stopAt(stop).at) {
    box = document.querySelector(sel).getBoundingClientRect();
    side = where;
    top = where === 'above' ? box.top - h - gap : box.bottom + gap;
    if (top >= edge && top + h <= innerHeight - edge) break;
  }
  const fits = Math.max(edge, Math.min(top, innerHeight - h - edge));
  // On the board, sliding off the top as the page scrolls is right: clamping would cover squares.
  bubble.style.top = `${stopAt(stop).at === OVER_BOARD ? top : fits}px`;
  const left = Math.max(edge, Math.min(box.left, document.documentElement.clientWidth - w - edge));
  bubble.style.left = `${left}px`;
  bubble.style.setProperty('--tail', `${Math.max(24, Math.min(box.left - left + Math.min(box.width / 2, 33) - 9, w - 40))}px`);
  bubble.dataset.side = fits === top ? side : '';
}
const tourSizes = new ResizeObserver(placeTour); // e.g. the sign-in window grows when its buttons load
window.addEventListener('resize', placeTour);
window.addEventListener('scroll', placeTour, { passive: true });
$('tour-back').onclick = () => goTo(stop - 1);
$('tour-skip').onclick = leaveTour;
$('tour-next').onclick = () => {
  const n = stop;
  if (n === STOPS.length - 1) return leaveTour();
  if (STOPS[n].play) navForward(); // plays the arrow's move, which goes on by itself
  if (stop === n) goTo(n + 1);
};

/*
 * Move review: ◀ steps back through the moves played this run, ▶ forward again. ▶ at the current position
 * plays the next move: the opponent's at once, or yours for you (counted like a hinted move, not as recall).
 */
let view = null; // moves shown while reviewing earlier positions; null: the current position
let live = null; // what the panel showed at the current position, put back on returning to it
let pendingPlay = null; // the queued opponent move, so ▶ can play it without waiting
let given = false; // the move being made was played by ▶, not by the user
let inRow = 0; // right moves in a row without help, this session

function updateNav() {
  $('nav-back').disabled = !path?.length || view === 0;
  $('nav-fwd').disabled = !chess || (view === null && !pendingPlay && cg.state.movable.color !== side);
}

/** Show the position after the first `n` moves of the run; `n === path.length` returns to playing. */
function showPly(n) {
  if (n >= path.length) return leaveReview();
  if (view === null) { // keep the current position's panel to put back later
    live = { status: statusText(), cls: $('status').className, hint: $('hint-text').textContent,
      moves: $('moves').textContent, shapes: cg.state.drawable.autoShapes, pending: !!pendingPlay };
    clearTimeout(pendingMove);
  }
  view = n;
  const at = path.slice(0, n);
  const pos = new Chess();
  let last;
  for (const san of at.slice(0, -1)) pos.move(san);
  const why = n ? whyMove(at.slice(0, -1), at.at(-1), pos) : '';
  if (n) last = pos.move(at.at(-1));
  cg.set({ fen: pos.fen(), turnColor: d.sideToMove(at), lastMove: last ? [last.from, last.to] : undefined,
    check: pos.inCheck(), movable: { color: undefined, dests: new Map() } });
  // As during play: the last move explained, and with hints on, your next move shown.
  const next = $('hints').checked && d.sideToMove(at) === side ? path[n] : null;
  const nextWhy = next ? whyMove(at, next, pos) : '';
  cg.setAutoShapes([...(n ? notes.noteShapes(d.nodeAt(tree, at).x, d.sideToMove(at.slice(0, -1)) === side) : []),
    ...(next ? arrowsFor([next], pos) : [])]);
  setStatus(`Reviewing move ${n} of ${path.length}${n ? `: ${d.formatLine(at, n - 1)}` : ' (start position)'}.`
    + `${why ? `\n${why}` : ''}\n▶ goes forward; play on from the current position.`, 'review');
  $('hint-text').textContent = next ? `Hint: ${next}${nextWhy ? `. ${nextWhy}` : ''}` : '';
  $('moves').textContent = '';
  $('hint-btn').disabled = true;
  updateNav();
}

function leaveReview() {
  if (view === null) return;
  const s = live;
  view = live = null;
  const userTurn = !s.pending && s.cls !== 'end' && d.sideToMove(path) === side;
  render(userTurn);
  setStatus(s.status, s.cls);
  $('hint-text').textContent = s.hint;
  $('moves').textContent = s.moves;
  cg.setAutoShapes(s.shapes);
  $('hint-btn').disabled = !userTurn;
  if (s.pending) pendingMove = setTimeout(pendingPlay, 450);
  updateNav();
}

function navBack() {
  const at = view ?? path.length;
  if (at) showPly(at - 1);
}
function navForward() {
  if (view !== null) return showPly(view + 1);
  if (pendingPlay) { clearTimeout(pendingMove); return pendingPlay(); }
  if (cg.state.movable.color !== side) return; // variation over
  const san = path.length < target.path.length ? target.path[path.length] : allowedMoves()[0];
  const m = new Chess(chess.fen()).move(san);
  hinted = given = true;
  onUserMove(m.from, m.to);
}
$('nav-back').onclick = navBack;
$('nav-fwd').onclick = navForward;
document.addEventListener('keydown', (e) => {
  if ($('drill').hidden || !$('celebrate').hidden || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest?.('input, textarea, select')) return;
  if (e.key === 'ArrowLeft' && !$('nav-back').disabled) { e.preventDefault(); navBack(); }
  if (e.key === 'ArrowRight' && !$('nav-fwd').disabled) { e.preventDefault(); navForward(); }
});

$('progress-back').onclick = () => { show('picker'); renderList(); };
$('back').onclick = () => (review ? openReview(review.from) : $('progress-back').onclick());
$('rank-btn').onclick = () => { renderProgress(); show('progress'); window.scrollTo(0, 0); };

/** Each opening family the player has started: variations started, out of total, and average mastery. */
function openingProgress() {
  const now = Date.now();
  const keys = Object.keys(progress);
  const out = [];
  for (const g of groups) {
    // Started = practiced a position past the opening's own first move. Earlier positions (like Black's reply
    // to 1.e4) are shared by many openings, so they alone would mark openings never drilled as started.
    const root = d.keyOf(g.root.path);
    if (!keys.some((k) => k === root || k.startsWith(`${root} `))) continue;
    const color = sideFor(g.root);
    const vars = d.variationsIn(book, g.root.path, color, mine());
    const own = d.ownPositions(book, vars, color);
    const started = vars.filter((v) => d.variationState(book, v.path, color, progress, now, own.get(d.keyOf(v.path))).state !== 'new').length;
    if (started) out.push({ g, color, total: vars.length, started, fill: openingFill(vars, color, now, book) });
  }
  return out.sort((a, b) => b.fill - a.fill);
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** A progress bar; `behind` (optional, >= fraction) draws a lighter second fill under the main one. */
const barEl = (fraction, behind = 0) => {
  const bar = document.createElement('span');
  bar.className = 'meter';
  bar.setAttribute('aria-hidden', 'true'); // the text beside each bar already says the same
  const pct = (f) => `${Math.round(Math.min(1, f) * 100)}%`;
  bar.innerHTML = '<span class="behind"></span><span></span>';
  bar.firstChild.style.width = pct(behind);
  bar.lastChild.style.width = pct(fraction);
  return bar;
};

/** Progress page: current and best streak, and a calendar of the last 18 weeks (a column per week). */
function renderStreak() {
  const now = Date.now();
  const run = streak.streaks(days, now);
  const card = $('streak');
  card.innerHTML = '<div class="streak-head"><span class="flame" aria-hidden="true">🔥</span><div>'
    + '<p class="streak-now"></p><p class="muted"></p></div></div><div class="calendar" role="img"></div>'
    + '<p class="small muted cal-legend">Less <span class="c0"></span><span class="c1"></span><span class="c2"></span>'
    + '<span class="c3"></span><span class="c4"></span> More</p>';
  card.querySelector('.flame').classList.toggle('out', !run.today);
  card.querySelector('.streak-now').textContent = run.current
    ? `${run.current}-day streak` : 'No streak yet';
  card.querySelector('.muted').textContent = [
    run.today ? 'You played today. Come back tomorrow to keep it going.'
      : run.current ? 'Play a move today to keep your streak.' : 'Play a move on two days in a row to start one.',
    run.best > 1 ? `Best: ${run.best} days.` : '',
  ].join(' ');
  const today = streak.dayKey(now);
  const weekday = new Date(now).getDay(); // 0 = Sunday: each column runs Sunday to Saturday
  const start = streak.addDays(today, -weekday - 17 * 7);
  const level = (n) => (!n ? 0 : n < 5 ? 1 : n < 15 ? 2 : n < 30 ? 3 : 4);
  const cells = [];
  let active = 0;
  for (let i = 0; i <= 17 * 7 + weekday; i++) {
    const k = streak.addDays(start, i);
    const n = days[k] ?? 0;
    if (n) active++;
    const c = document.createElement('span');
    c.className = `c${level(n)}${k === today ? ' today' : ''}`;
    c.title = `${new Date(`${k}T12:00`).toLocaleDateString([], { month: 'short', day: 'numeric' })}: ${n} move${n === 1 ? '' : 's'}`;
    cells.push(c);
  }
  card.querySelector('.calendar').replaceChildren(...cells);
  card.querySelector('.calendar').setAttribute('aria-label', `Days played in the last 18 weeks: ${active}`);
}

/** The board's own piece image: the ♟ characters look different on every device (the pawn is also an emoji). */
function pieceIcon(name) {
  const wrap = document.createElement('span');
  wrap.className = 'cg-wrap piece-icon';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.append(document.createElement('piece'));
  wrap.firstChild.className = `${name.toLowerCase()} white`;
  return wrap;
}

function renderProgress() {
  const ps = st.positionStats(progress, Date.now());
  const ops = openingProgress();

  const rank = st.rankFor(ps.practiced);
  $('rank').innerHTML = '<span class="rank-icon" aria-hidden="true"></span><div class="rank-body">'
    + '<p class="rank-name"></p><p class="muted"></p><p class="small muted rank-next"></p></div>';
  $('rank').querySelector('.rank-icon').append(pieceIcon(rank.name));
  $('rank').querySelector('.rank-name').textContent = `Rank: ${rank.name}`;
  $('rank').querySelector('.muted').textContent = ps.seen
    ? `${plural(ps.practiced, 'position')} practiced`
    : 'Practice an opening to start climbing the ranks.';
  const next = $('rank').querySelector('.rank-next');
  if (rank.next) next.append(`${rank.toNext} more to `, pieceIcon(rank.next.name), ` ${rank.next.name}`);
  else next.textContent = 'Top rank. Keep your positions fresh!';
  next.before(barEl(rank.next ? (ps.practiced - rank.at) / (rank.next.at - rank.at) : 1));

  renderStreak();

  const mastered = ops.filter((o) => o.fill >= MASTERED).length;
  $('tiles').replaceChildren(...[
    [ps.today, `position${ps.today === 1 ? '' : 's'} played today`],
    [ps.seen, `position${ps.seen === 1 ? '' : 's'} seen`],
    ...[ops.reduce((n, o) => n + o.started, 0)].map((n) => [n, `variation${n === 1 ? '' : 's'} started`]),
    [mastered, `opening${mastered === 1 ? '' : 's'} mastered`],
  ].map(([n, label]) => {
    const tile = document.createElement('div');
    tile.className = 'tile';
    tile.innerHTML = '<strong></strong><span></span>';
    tile.firstChild.textContent = n;
    tile.lastChild.textContent = label;
    return tile;
  }));

  const due = d.dueReview(book, groups, progress, Date.now(), mine());
  $('review-due').hidden = !due.items.length;
  if (due.items.length) {
    $('review-due').textContent = `↻ Review queue: ${plural(due.due, 'move')} across ${plural(due.items.length, 'variation')}`;
    $('review-due').onclick = () => openReview('progress');
  }

  // Nudge toward the opening closest to being mastered (ops is sorted by mastery, highest first).
  const goal = ops.find((o) => o.fill < MASTERED);
  $('nudge').hidden = !goal;
  if (goal) {
    $('nudge').textContent = `The ${goal.g.name} is ${pct(goal.fill)} mastered. Keep going`;
    $('nudge').onclick = () => startDrill(goal.g.root, goal.color);
  }

  $('ladder').replaceChildren(...ps.levels.map((n, i) => {
    const seg = document.createElement('span');
    seg.className = `l${i}`;
    seg.style.flexGrow = n;
    return seg;
  }));
  $('ladder').setAttribute('aria-label', st.LEVELS.map((name, i) => `${name}: ${ps.levels[i]}`).join(', '));
  $('ladder-legend').replaceChildren(...st.LEVELS.map((name, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="swatch l${i}"></span><span></span> <strong></strong>`;
    li.children[1].textContent = name;
    li.children[2].textContent = ps.levels[i];
    return li;
  }).reverse());

  if (!ops.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'No openings started yet.';
    $('my-openings').replaceChildren(li);
  } else {
    $('my-openings').replaceChildren(...ops.map((o) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.innerHTML = '<span><span class="name"></span><span class="line"></span></span><span class="eco"></span>';
      btn.querySelector('.name').textContent = o.g.name;
      if (o.fill >= MASTERED) btn.querySelector('.name').insertAdjacentHTML('afterbegin',
        '<span aria-hidden="true">🏆 </span><span class="sr-only">Mastered: </span>');
      btn.querySelector('.line').textContent = `as ${o.color}`;
      btn.querySelector('.line').after(barEl(o.fill));
      btn.querySelector('.eco').textContent = `${pct(o.fill)} mastered · ${o.started} of ${o.total} started`;
      btn.title = `Practice the ${o.g.name}`;
      btn.onclick = () => startDrill(o.g.root, o.color);
      li.append(btn);
      return li;
    }));
  }

  renderHistory();

  const weak = d.weakPositions(progress).map((w) => ({ ...w, ...lookup(d.keyOf(w.path)) }));
  if (!weak.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'No missed positions yet.';
    return $('weak').replaceChildren(li);
  }
  $('weak').replaceChildren(...weak.map((w) => {
    const { name, eco, tree: t } = w;
    const color = d.sideToMove(w.path);
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = '<span><span class="name"></span><span class="line"></span></span><span class="eco"></span>';
    btn.querySelector('.name').textContent = name || 'Starting position';
    btn.querySelector('.line').textContent = `${d.formatLine(w.path) || 'First move'} · as ${color}`;
    btn.querySelector('.eco').textContent = `missed ${w.misses}× · ${pct(d.fill(w, Date.now()))} known`;
    btn.title = 'Practice this position';
    // practicing a position means playing the side to move there
    // key '' for a trick position: no favorite star there (its path could look like a book opening's)
    btn.onclick = () => startDrill({ name: name || 'Starting position', eco, path: w.path, tree: t, key: t === book ? undefined : '' }, color);
    li.append(btn);
    return li;
  }));
}
/** "5 min ago", "3 h ago", "yesterday", or a date: when a run in the history was played. */
function ago(t, now = Date.now()) {
  const min = Math.round((now - t) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.round(min / 60)} h ago`;
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
  return days === 1 ? 'yesterday' : new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/** Progress page: the last variations played to the end; each one drills that variation again. */
function renderHistory() {
  if (!history.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'Play a variation to the end and it shows up here.';
    return $('history').replaceChildren(li);
  }
  $('history').replaceChildren(...history.map((h) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = '<span><span class="name"></span><span class="line"></span></span><span class="eco"></span>';
    btn.querySelector('.name').textContent = h.name;
    btn.querySelector('.line').textContent = `as ${h.side} · ${ago(h.t)}`;
    btn.querySelector('.eco').textContent = `${pct(h.fill)} mastered${h.weak ? ' · missed a move' : ''}`;
    btn.title = `Practice ${h.name} again`;
    btn.onclick = () => {
      const at = lookup(h.key); // its tree and moves (trick keys carry their prefix)
      const o = openingByKey.get(h.root);
      if (o && d.keyOf(at.path).startsWith(d.keyOf(o.path))) return startDrill(o, h.side, { name: h.name, eco: at.eco, path: at.path });
      startDrill({ name: at.name || h.name, eco: at.eco, path: at.path, tree: at.tree, key: at.tree === book ? undefined : '' }, h.side);
    };
    li.append(btn);
    return li;
  }));
}

$('next').onclick = nextVariation;
$('restart').onclick = () => newLine(true);

// ---------- End-of-variation celebration over the board ----------
const cel = $('celebrate');
const CONFETTI = ['#f2c040', '#66bb6a', '#42a5f5', '#ef5350', '#ab47bc', '#ff8a50'];
/** Confetti and a card over the board: `title`, `text`, and Repeat / Next buttons right there. */
function celebrate(title, text) {
  cel.querySelector('.big').textContent = title;
  cel.querySelector('.sub').textContent = text;
  cel.querySelector('.again').hidden = !canRepeat(); // Next already says "Drill again"
  cel.querySelector('.next').textContent = $('next').textContent;
  cel.querySelector('.confetti').replaceChildren(...Array.from({ length: 48 }, (_, i) => {
    const bit = document.createElement('i');
    bit.style.cssText = `left:${Math.random() * 100}%;background:${CONFETTI[i % CONFETTI.length]};`
      + `--delay:${(Math.random() * 0.6).toFixed(2)}s;--dur:${(1.6 + Math.random() * 1.2).toFixed(2)}s;`
      + `--drift:${Math.round(Math.random() * 80 - 40)}px;--spin:${Math.round(Math.random() * 720 - 360)}deg`;
    return bit;
  }));
  cel.hidden = false;
  // Keyboard players land on Next, unless they're typing moves (Enter there would skip ahead by accident).
  if (document.activeElement !== $('move-input')) cel.querySelector('.next').focus({ preventScroll: true });
}
// A declaration, not a const: newLine may call it before this part of the module has run.
function hideCelebration() { $('celebrate').hidden = true; }
cel.querySelector('.again').onclick = () => $('restart').click();
cel.querySelector('.next').onclick = () => $('next').click();
cel.querySelector('.close').onclick = hideCelebration;
cel.onclick = (e) => { if (e.target === cel) hideCelebration(); }; // a click beside the card shows the board
cel.onkeydown = (e) => { if (e.key === 'Escape') hideCelebration(); };


// ---------- Account and sync (optional) ----------
// Guests never load Supabase: the library is fetched only when someone signs in or has signed in before.
const SB_URL = 'https://auxafwswxcwznzstrdgf.supabase.co';
const SB_KEY = 'sb_publishable_izy_yJ9-VTpFVZ668DLOvQ_wsaZ_Nhm'; // publishable key: public by design; row-level security limits access
const SITE = isTestSite ? 'test' : 'main';
let sb, session, syncTimer, syncing = false, syncAgain = false;

/**
 * Add one to this hour's total for 'page_load', 'drill_start' or 'drill_finish' (see count_event in
 * supabase/schema.sql). Sends no ID; a signed-in player's token is only used to count them as signed in.
 */
async function countEvent(event) {
  if (location.hostname !== 'chesspuppy.com') return; // not local copies or forks
  try {
    const token = (await sb?.auth.getSession())?.data.session?.access_token;
    await fetch(`${SB_URL}/rest/v1/rpc/count_event`, {
      method: 'POST',
      keepalive: true, // still sent if the page is closing
      headers: { apikey: SB_KEY, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify({ p_site: SITE, p_event: event }),
    });
  } catch { /* a missed count doesn't matter to the player */ }
}

function touchSettings() {
  store.set('settingsT', String(Date.now()));
  scheduleSync();
}
const localSettings = () => ({
  side: sidePref, hints: $('hints').checked ? 'on' : 'off', deviations: $('deviations').checked ? 'on' : 'off', alternatives: mine() ? 'on' : 'off', coords: $('coords').checked ? 'on' : 'off', sounds: $('sounds').checked ? 'on' : 'off', name: displayName, collapsed: [...collapsed], t: Number(store.get('settingsT') ?? 0),
});
function applySettings(s) {
  if (['auto', 'white', 'black'].includes(s.side)) sidePref = s.side;
  if (s.hints === 'on' || s.hints === 'off') $('hints').checked = s.hints === 'on';
  const dev = s.deviations ?? s.surprises; // 'surprises' in settings synced before the rename
  if (dev === 'on' || dev === 'off') $('deviations').checked = dev === 'on';
  if (s.alternatives === 'on' || s.alternatives === 'off') $('alternatives').checked = s.alternatives === 'on';
  if (s.coords === 'on' || s.coords === 'off') { $('coords').checked = s.coords === 'on'; applyCoords(); }
  if (s.sounds === 'on' || s.sounds === 'off') $('sounds').checked = s.sounds === 'on';
  if (Array.isArray(s.collapsed)) { collapsed.clear(); for (const l of s.collapsed) collapsed.add(l); }
  if (typeof s.name === 'string' && (s.name === '' || !nameProblem(s.name))) displayName = s.name;
  store.set('name', displayName);
  store.set('side', sidePref);
  store.set('hints', $('hints').checked ? 'on' : 'off');
  store.set('deviations', $('deviations').checked ? 'on' : 'off');
  store.set('alternatives', mine() ? 'on' : 'off');
  store.set('coords', $('coords').checked ? 'on' : 'off');
  store.set('sounds', $('sounds').checked ? 'on' : 'off');
  store.set('collapsed', JSON.stringify([...collapsed]));
  store.set('settingsT', String(s.t));
  for (const r of document.querySelectorAll('input[name=side]')) r.checked = r.value === sidePref;
  $('hint-btn').hidden = $('hints').checked;
}

function scheduleSync() {
  if (!session) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(sync, 2000); // batch a burst of answers into one upload
}

/** Pull the account copy, merge (newest answer per position wins), keep the result here, upload if needed. */
async function sync() {
  if (!session) return;
  if (syncing) { syncAgain = true; return; }
  syncing = true;
  clearTimeout(syncTimer);
  syncTimer = undefined;
  setSyncState('Syncing…');
  try {
    const { data, error } = await sb.from('user_data').select('progress, settings').eq('site', SITE).maybeSingle();
    if (error) throw error;
    const merged = mergeProgress(progress, data?.progress);
    const local = localSettings();
    const settings = mergeSettings(local, data?.settings);
    // Favorites ride along in the settings column but merge per opening, so stars from two devices combine.
    const favs = fav.mergeFavorites(favorites, data?.settings?.favorites);
    const mergedDays = streak.mergeDays(days, data?.settings?.days); // per day, like favorites
    const mergedHistory = hist.mergeHistory(history, data?.settings?.history);
    if (!hist.sameHistory(mergedHistory, history)) {
      history = mergedHistory;
      store.set('history', JSON.stringify(history));
    }
    let changedHere = false;
    if (!streak.sameDays(mergedDays, days)) {
      days = mergedDays;
      store.set('days', JSON.stringify(days));
      renderRankBtn();
    }
    if (!fav.sameFavorites(favs, favorites)) {
      favorites = favs;
      store.set('favorites', JSON.stringify(favorites));
      changedHere = true;
      if (!$('drill').hidden) renderDrillStar();
    }
    if (countChanged(merged, progress)) {
      progress = merged;
      store.set('progress', JSON.stringify(progress));
      renderRankBtn();
      changedHere = true;
    }
    if (settings !== local) { applySettings(settings); changedHere = true; }
    if (changedHere && !$('picker').hidden) renderList();
    if (!data || countChanged(merged, data.progress) || (data.settings?.t ?? 0) !== settings.t
      || !fav.sameFavorites(favs, data.settings?.favorites) || !streak.sameDays(mergedDays, data.settings?.days)
      || !hist.sameHistory(mergedHistory, data.settings?.history)) {
      const { error: upErr } = await sb.from('user_data').upsert({
        user_id: session.user.id, site: SITE, progress: merged, settings: { ...settings, favorites: favs, days: mergedDays, history: mergedHistory },
        updated_at: new Date().toISOString(),
      });
      if (upErr) throw upErr;
    }
    setSyncState(`Synced at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
  } catch (err) {
    console.error('sync failed', err);
    setSyncState('Sync failed. Progress is still saved in this browser; it will retry after your next answer.');
  } finally {
    syncing = false;
    if (syncAgain) { syncAgain = false; scheduleSync(); }
  }
}
// Leaving the page: upload anything still waiting instead of dropping it.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && syncTimer) sync();
});

let authPending = false;
$('account-back').onclick = () => {
  show(returnTo);
  if (returnTo === 'picker') renderList();
};

function setSyncState(text) {
  const el = document.querySelector('#account .sync-state');
  if (el) el.textContent = text;
}

/** The name the login provider gave the account. */
const accountName = (u) => {
  const m = u.user_metadata ?? {};
  return m.user_name ?? m.preferred_username ?? m.full_name ?? m.name ?? u.email ?? 'ChessPuppy user';
};
// The name the player picked on the account page ('' = none: the account's name is used). Synced in settings.
let displayName = store.get('name') ?? '';
const userName = (u) => displayName || accountName(u);

// Login providers the app knows how to label, in button order. One shows up once it's enabled in Supabase.
const PROVIDERS = { github: 'GitHub', google: 'Google' };
let enabledProviders; // promise of the PROVIDERS keys (plus 'email') enabled in Supabase, fetched once
function getProviders() {
  enabledProviders ??= fetch(`${SB_URL}/auth/v1/settings`, { headers: { apikey: SB_KEY } })
    .then((r) => r.json())
    .then((cfg) => [...Object.keys(PROVIDERS), 'email'].filter((p) => cfg.external?.[p]))
    .catch(() => ['github']); // settings unreachable: offer the original provider
  return enabledProviders;
}

// Provider logos: the GitHub mark from Octicons (MIT) and Google's "G", as used on their sign-in buttons.
const PROVIDER_ICONS = {
  github: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>',
  google: '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
};

/** Fill `el` with one "Continue with …" button per enabled provider, logo first. */
function providerButtons(el) {
  getProviders().then((list) => el?.replaceChildren(...list.filter((p) => PROVIDERS[p]).map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'provider';
    b.innerHTML = `${PROVIDER_ICONS[p] ?? ''}<span></span>`;
    b.lastChild.textContent = `Continue with ${PROVIDERS[p]}`;
    b.onclick = () => signIn(p);
    return b;
  })));
}

const signInDialog = $('sign-in-dialog');
const emailForm = signInDialog.querySelector('.email-form');
const codeForm = signInDialog.querySelector('.code-form');
const signInNote = (text) => { signInDialog.querySelector('.note').textContent = text; };
let codeEmail = ''; // where the last sign-in code went

function openSignIn() {
  signInNote('');
  codeForm.hidden = true;
  providerButtons(signInDialog.querySelector('.providers'));
  getProviders().then((list) => { emailForm.hidden = !list.includes('email') || !codeForm.hidden; });
  signInDialog.showModal();
}

/** Email sign-in, step 1: Supabase emails a one-time code (and creates the account on first use). */
async function sendCode(email) {
  signInNote('');
  const buttons = signInDialog.querySelectorAll('form button');
  buttons.forEach((b) => { b.disabled = true; });
  try {
    await initAuth();
    const { error } = await sb.auth.signInWithOtp({
      email, options: { emailRedirectTo: location.origin + location.pathname },
    });
    if (error) throw error;
    codeEmail = email;
    codeForm.querySelector('.sent-to').textContent = email;
    codeForm.querySelector('input').value = '';
    emailForm.hidden = true;
    codeForm.hidden = false;
    codeForm.querySelector('input').focus();
  } catch (err) {
    signInNote(`Could not send the code: ${err.message}`);
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}
emailForm.onsubmit = (e) => {
  e.preventDefault();
  sendCode(emailForm.querySelector('input').value.trim());
};
codeForm.querySelector('.resend').onclick = () => sendCode(codeEmail);
codeForm.querySelector('.back').onclick = () => {
  signInNote('');
  codeForm.hidden = true;
  emailForm.hidden = false;
  emailForm.querySelector('input').focus();
};
/** Step 2: the code from the email signs in; onAuthStateChange then syncs and redraws. */
codeForm.onsubmit = async (e) => {
  e.preventDefault();
  signInNote('');
  const token = codeForm.querySelector('input').value.replace(/\s/g, '');
  const { error } = await sb.auth.verifyOtp({ email: codeEmail, token, type: 'email' });
  if (error) return signInNote(`That code didn't work: ${error.message}`);
  signInDialog.close();
};
signInDialog.addEventListener('close', () => { if (STOPS[stop]?.signIn) leaveTour(); }); // the tour's last stop
signInDialog.querySelector('.close').onclick = () => signInDialog.close();
signInDialog.onclick = (e) => { if (e.target === signInDialog) signInDialog.close(); }; // click on the backdrop

async function signIn(provider) {
  try {
    await initAuth();
    const { error } = await sb.auth.signInWithOAuth({
      provider, options: { redirectTo: location.origin + location.pathname },
    });
    if (error) throw error;
  } catch (err) {
    if (signInDialog.open) signInDialog.querySelector('.note').textContent = `Sign-in failed: ${err.message}`;
    else renderAccount(`Sign-in failed: ${err.message}`);
  }
}

let returnTo = 'picker'; // the view the account page's back button returns to
function openAccount() {
  if (stop !== null) returnTo = 'picker'; // not back to the tour's demo board
  else if ($('account-page').hidden) returnTo = ['picker', 'progress', 'review-page', 'drill'].find((v) => !$(v).hidden) ?? 'picker';
  show('account-page');
  window.scrollTo(0, 0);
}

/** Top bar: "Sign in" for guests, the account's avatar (or initial) when signed in. Both open the account page. */
function renderNav() {
  const slot = $('nav-account');
  slot.replaceChildren();
  if (authPending) return; // a returning user: don't flash "Sign in" before the saved session loads
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.onclick = openAccount;
  if (session) {
    const m = session.user.user_metadata ?? {};
    btn.className = 'avatar';
    btn.title = `Account (${userName(session.user)})`;
    btn.setAttribute('aria-label', btn.title);
    const initial = document.createElement('span');
    initial.textContent = userName(session.user).slice(0, 1).toUpperCase();
    btn.append(initial);
    if (m.avatar_url) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = m.avatar_url;
      img.onerror = () => img.remove(); // fall back to the initial
      btn.append(img);
    }
  } else {
    btn.className = 'sign-in-nav';
    btn.textContent = 'Sign in';
    btn.onclick = openSignIn;
  }
  slot.append(btn);
}

/** Account deletion: warns, offers a backup, and only deletes once "I understand" is typed. */
const deleteDialog = $('delete-dialog');
const deleteInput = $('delete-confirm');
const deleteBtn = deleteDialog.querySelector('[type=submit]');
function openDeleteDialog() {
  deleteInput.value = '';
  $('delete-local').checked = false;
  deleteBtn.disabled = true;
  deleteDialog.querySelector('.note').textContent = '';
  deleteDialog.showModal();
  deleteInput.focus();
}
deleteInput.oninput = () => { deleteBtn.disabled = deleteInput.value.trim().toLowerCase() !== 'i understand'; };
deleteDialog.querySelector('.backup-first').onclick = () => $('export').click();
for (const b of deleteDialog.querySelectorAll('.close, .cancel')) b.onclick = () => deleteDialog.close();
deleteDialog.querySelector('form').onsubmit = async (e) => {
  e.preventDefault();
  if (deleteBtn.disabled) return; // Enter in the box before the phrase is typed
  deleteBtn.disabled = true;
  const { error } = await sb.rpc('delete_my_account');
  if (error) {
    deleteBtn.disabled = false;
    deleteDialog.querySelector('.note').textContent = `Could not delete the account: ${error.message}`;
    return;
  }
  deleteDialog.close();
  await sb.auth.signOut();
  if ($('delete-local').checked) {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
    store.set('progress', '{}'); // so the pre-prefix migration doesn't copy old progress back in
    return location.reload(); // start fresh, as a new guest
  }
  renderAccount('Account deleted. Your progress stays in this browser.');
};

/** The account page, plus the top bar entry that leads to it. */
function renderAccount(message = '') {
  renderNav();
  const box = $('account');
  if (session) {
    const m = session.user.user_metadata ?? {};
    $('account-title').textContent = 'Account';
    const provider = session.user.app_metadata?.provider;
    box.innerHTML = `<p>Signed in with <span class="via"></span> as <strong class="who"></strong>.</p>
      <form class="name-form" novalidate>
        <label for="display-name">Display name</label>
        <span class="name-row"><input id="display-name" autocomplete="nickname" maxlength="${NAME_MAX}"
          aria-describedby="name-msg"><button type="submit">Save</button></span>
        <small id="name-msg" class="muted" role="status"></small>
      </form>
      <p class="sync-state muted" role="status"></p>
      <p>Your progress and settings sync across every device where you sign in.</p>
      <p class="account-actions"><button type="button" class="sign-out">Sign out</button></p>
      <p class="muted small note"></p>`;
    // below the backup section, at the bottom of the page
    $('account-delete').hidden = false;
    $('account-delete').innerHTML = `<h3>Delete account</h3>
      <p class="muted">Removes your account and the progress saved to it. Progress in this browser is kept.</p>
      <p class="account-actions"><button type="button" class="delete danger">Delete account</button></p>`;
    box.querySelector('.via').textContent = PROVIDERS[provider] ?? (provider === 'email' ? 'email' : 'your account');
    box.querySelector('.who').textContent = accountName(session.user);
    const nameInput = box.querySelector('#display-name');
    nameInput.value = displayName;
    nameInput.placeholder = accountName(session.user).slice(0, NAME_MAX);
    const nameMsg = box.querySelector('#name-msg');
    box.querySelector('.name-form').onsubmit = (e) => {
      e.preventDefault();
      const name = tidyName(nameInput.value);
      const problem = name && nameProblem(name);
      nameInput.setAttribute('aria-invalid', problem ? 'true' : 'false');
      if (problem) { nameMsg.textContent = problem; return nameInput.focus(); }
      displayName = name;
      store.set('name', displayName);
      touchSettings();
      renderNav();
      nameInput.value = name;
      nameMsg.textContent = name ? `Saved. ChessPuppy calls you ${name}.` : 'Saved. Using your account name.';
    };
    box.querySelector('.sign-out').onclick = async () => {
      await sb.auth.signOut();
      renderAccount('Signed out. Your progress stays in this browser.');
    };
    $('account-delete').querySelector('.delete').onclick = openDeleteDialog;
  } else {
    $('account-title').textContent = 'Sign in';
    $('account-delete').hidden = true;
    box.innerHTML = `<p>ChessPuppy works without an account: as a guest, your progress is saved in this browser.</p>
      <p>Sign in to sync your progress and settings across your devices. New here? Signing in the first time
      creates your account, and the progress you already have in this browser comes with you.</p>
      <p class="account-actions"><button type="button" class="open-sign-in">Sign in</button></p>
      <p class="muted small note"></p>`;
    box.querySelector('.open-sign-in').onclick = openSignIn;
  }
  const note = box.querySelector('.note');
  if (note) note.textContent = message;
}

async function initAuth() {
  if (sb) return;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/supabase.js?v=dev';
    s.onload = resolve;
    s.onerror = () => reject(new Error('could not load the sign-in library'));
    document.head.append(s);
  });
  sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { flowType: 'pkce' } });
  sb.auth.onAuthStateChange((event, s) => {
    session = s;
    if (event === 'SIGNED_OUT') { clearTimeout(syncTimer); syncTimer = undefined; }
    if (event !== 'TOKEN_REFRESHED') renderAccount();
    if (s && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) setTimeout(sync); // not awaited inside the auth callback
  });
  await sb.auth.getSession(); // finishes the GitHub redirect (?code=...) before the URL is tidied
  const params = new URLSearchParams(location.search);
  if (params.has('code') || params.has('error')) {
    if (params.has('error')) {
      renderAccount(`Sign-in failed: ${params.get('error_description') ?? params.get('error')}`);
      openAccount();
    }
    window.history.replaceState(null, '', location.pathname);
  }
}

const returningUser = Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k));
const params = new URLSearchParams(location.search);
if (returningUser || params.has('code') || params.has('error')) {
  authPending = true;
  renderAccount();
  initAuth()
    .catch((err) => renderAccount(`Sign-in unavailable: ${err.message}`))
    .finally(() => {
      authPending = false;
      renderNav();
      if (!params.has('code') && !params.has('error')) countEvent('page_load'); // not the return from signing in
    });
} else {
  renderAccount();
  countEvent('page_load');
}

renderList();
if (firstVisit && !returningUser && !params.has('code') && !params.has('error')) goTo(0);
