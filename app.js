import { Chess } from './vendor/chess.js';
import { Chessground } from './vendor/chessground/chessground.min.js';
import * as d from './lib/drill.js';

const $ = (id) => document.getElementById(id);
const tree = await (await fetch('data/tree.json')).json();
const openings = d.listOpenings(tree);

// Saved settings are prefixed: GitHub Pages project sites share one origin, so bare keys could collide.
const store = {
  get: (k) => localStorage.getItem(`chesspuppy:${k}`),
  set: (k, v) => localStorage.setItem(`chesspuppy:${k}`, v),
};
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
const save = () => store.set('progress', JSON.stringify(progress));
const recommended = d.recommendedSides(openings);
let sidePref = store.get('side') ?? 'auto'; // 'auto' | 'white' | 'black'
const sideFor = (o) => (sidePref === 'auto' ? recommended.get(d.familyOf(o.name)) : sidePref);
let side; // the color being drilled

// ---------- Picker ----------

function renderList() {
  const q = $('search').value.trim().toLowerCase();
  const hits = q
    ? openings.filter((o) => o.name.toLowerCase().includes(q) || o.eco.toLowerCase().startsWith(q))
    : openings.filter((o) => !o.name.includes(':')); // families only until the user searches
  const shown = hits.slice(0, 100);
  $('hint').textContent = q
    ? `${hits.length} match${hits.length === 1 ? '' : 'es'}${hits.length > 100 ? ', showing 100' : ''}`
    : 'Opening families. Search to find variations.';
  const now = Date.now();
  $('openings').replaceChildren(...shown.map((o) => {
    const color = sideFor(o);
    const { total, due } = d.countPositions(d.nodeAt(tree, o.path), o.path, color, progress, now);
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = '<span></span><span class="eco"></span>';
    btn.firstChild.textContent = o.name;
    const tag = sidePref === 'auto' ? ` · ${color === 'white' ? 'White' : 'Black'}` : '';
    btn.lastChild.textContent = `${o.eco}${tag} · ${due}/${total} due`;
    btn.onclick = () => startDrill(o, color);
    li.append(btn);
    return li;
  }));
}

for (const r of document.querySelectorAll('input[name=side]')) {
  r.checked = r.value === sidePref;
  r.onchange = () => { sidePref = r.value; store.set('side', sidePref); renderList(); };
}
$('search').oninput = renderList;

$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(progress)], { type: 'application/json' }));
  a.download = `chesspuppy-progress-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};
$('import').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const ok = data && typeof data === 'object' && !Array.isArray(data) &&
      Object.values(data).every((v) => Number.isInteger(v?.box) && Number.isFinite(v?.due));
    if (!ok) throw new Error('not a progress file');
    if (!confirm(`Replace current progress with ${Object.keys(data).length} positions from ${file.name}?`)) return;
    progress = data;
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

$('hints').checked = store.get('hints') === 'on';
$('hint-btn').hidden = $('hints').checked;
$('hints').onchange = () => {
  store.set('hints', $('hints').checked ? 'on' : 'off');
  $('hint-btn').hidden = $('hints').checked;
  if (chess && d.sideToMove(path) === side && !missed) showHint();
};
$('hint-btn').onclick = () => showHint(true);

/** Show the book moves as arrows before the user moves: always with the setting on, once with the button. */
function showHint(force = false) {
  const on = (force || $('hints').checked) && !!d.nodeAt(tree, path).c;
  if (on) hinted = true;
  const moves = on ? allowedMoves() : [];
  cg.setAutoShapes(on ? arrowsFor(moves) : []);
  $('hint-text').textContent = on ? `Hint: ${moves.join(' or ')}` : '';
}

function show(view) {
  for (const v of ['picker', 'progress', 'drill']) $(v).hidden = view !== v;
}

function startDrill(o, color) {
  root = opening = o;
  side = color;
  show('drill');
  makeBoard();
  $('subtitle').textContent = `${o.eco} · playing ${side}`;
  newLine();
}

function newLine() {
  clearTimeout(pendingMove); // a reply queued for the previous line must not land on this one
  chess = new Chess();
  path = [];
  lastMove = undefined;
  cg.setAutoShapes([]);
  setStatus('');
  $('moves').textContent = '';
  $('hint-text').textContent = '';
  renderLines();
  step();
}

/** Variation tree for the picked opening, as nested <details>; rows drill that variation. */
function renderLines() {
  const now = Date.now();
  const focusKey = d.keyOf(opening.path);
  const row = (item, from, isRoot) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'row';
    btn.dataset.key = d.keyOf(item.path);
    btn.classList.toggle('selected', btn.dataset.key === focusKey);
    const label = isRoot ? `All of ${root.name}` : item.name.split(': ').slice(1).join(': ') || item.name;
    const { total, due } = d.countPositions(d.nodeAt(tree, item.path), item.path, side, progress, now);
    btn.innerHTML = '<span><span class="nm"></span> <span class="mv"></span></span><span class="cnt"></span>';
    btn.querySelector('.nm').textContent = label;
    btn.querySelector('.mv').textContent = isRoot ? '' : d.formatLine(item.path, from);
    btn.querySelector('.cnt').textContent = total ? `${due}/${total} due` : '';
    btn.onclick = (e) => {
      e.preventDefault(); // don't toggle the surrounding <details>
      opening = isRoot ? root : { name: item.name, eco: item.eco, path: item.path };
      newLine();
    };
    return btn;
  };
  const build = (item, from, isRoot = false) => {
    if (!item.kids.length) {
      const div = document.createElement('div');
      div.className = 'leaf';
      div.append(row(item, from, isRoot));
      return div;
    }
    const det = document.createElement('details');
    // open the root and every ancestor of the focused variation
    det.open = isRoot || focusKey.startsWith(d.keyOf(item.path));
    const sum = document.createElement('summary');
    sum.append(row(item, from, isRoot));
    const kids = document.createElement('div');
    kids.className = 'kids';
    kids.append(...item.kids.map((k) => build(k, item.path.length)));
    det.append(sum, kids);
    return det;
  };
  $('lines').replaceChildren(build(d.namedTree(tree, root.path), root.path.length, true));
}

/** Highlight the deepest variation row on the current path. */
function markCurrent() {
  const rows = new Map([...$('lines').querySelectorAll('.row')].map((r) => [r.dataset.key, r]));
  for (const r of rows.values()) r.classList.remove('current');
  for (let i = path.length; i >= 0; i--) {
    const r = rows.get(d.keyOf(path.slice(0, i)));
    if (r) {
      r.classList.add('current');
      for (let el = r.closest('details'); el; el = el.parentElement.closest('details')) el.open = true;
      // scroll only the list; scrollIntoView would also scroll the page on phones
      const box = $('lines');
      if (r.offsetTop < box.scrollTop || r.offsetTop + r.offsetHeight > box.scrollTop + box.clientHeight) {
        box.scrollTop = r.offsetTop - box.clientHeight / 3;
      }
      break;
    }
  }
}

function setStatus(text, cls = '') {
  $('status').textContent = text;
  $('status').className = cls;
}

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
  markCurrent();
  const { name, eco } = d.nameAt(tree, path);
  $('title').textContent = name || opening.name;
  if (eco) $('subtitle').textContent = `${eco} · playing ${side}`;
  const { total, due } = d.countPositions(d.nodeAt(tree, opening.path), opening.path, side, progress, Date.now());
  $('due').textContent = total ? `${due} of ${total} positions in this line due for review.` : '';
}

const inTrunk = () => path.length < opening.path.length;

/** Book moves allowed here: the opening's own move while still reaching it, then any book move. */
function allowedMoves() {
  if (inTrunk()) return [opening.path[path.length]];
  return Object.keys(d.nodeAt(tree, path).c ?? {});
}

function step() {
  const node = d.nodeAt(tree, path);
  const userTurn = d.sideToMove(path) === side;
  if (!node.c) {
    render(false);
    $('hint-btn').disabled = true;
    $('moves').textContent = '';
    $('hint-text').textContent = '';
    return setStatus('Line complete: end of book. Press "Next line" for another branch.', 'good');
  }
  render(userTurn);
  $('hint-btn').disabled = !userTurn;
  if (userTurn) {
    missed = false;
    hinted = false;
    if (!$('status').classList.contains('good')) setStatus('Your move.');
    return showHint();
  }
  const san = inTrunk()
    ? opening.path[path.length]
    : d.pickOpponentMove(node, path, side, progress, Date.now());
  pendingMove = setTimeout(() => play(san), 450);
}

function play(san) {
  const m = chess.move(san);
  lastMove = [m.from, m.to];
  path.push(san);
  step();
}

function arrowsFor(sans) {
  const legal = chess.moves({ verbose: true });
  return sans.map((san) => {
    const m = legal.find((x) => x.san === san);
    return { orig: m.from, dest: m.to, brush: 'green' };
  });
}

function onUserMove(orig, dest) {
  const m = chess.move({ from: orig, to: dest, promotion: 'q' });
  const allowed = allowedMoves();
  if (allowed.includes(m.san)) {
    const key = d.keyOf(path);
    if (!hinted || missed) { // a hinted answer isn't recall: leave the position due
      progress[key] = d.grade(progress[key], !missed, Date.now());
      save();
    }
    const others = inTrunk() ? [] : allowed.filter((s) => s !== m.san);
    $('moves').textContent = others.length ? `Also book here: ${others.join(', ')}` : '';
    setStatus(missed ? `${m.san} — correct on retry.` : `${m.san} ✓`, 'good');
    cg.setAutoShapes([]);
    $('hint-text').textContent = '';
    lastMove = [m.from, m.to];
    path.push(m.san);
    return step();
  }
  chess.undo();
  const offBook = !Object.keys(d.nodeAt(tree, path).c ?? {}).includes(m.san);
  if (offBook) {
    missed = true;
    const key = d.keyOf(path);
    progress[key] = d.grade(progress[key], false, Date.now());
    save();
  }
  setStatus(offBook
    ? `${m.san} is not book. Try again.`
    : `${m.san} is book, but this drill is the ${opening.name}.`, 'bad');
  $('moves').textContent = `Book: ${allowed.join(', ')}`;
  render(true);
  cg.setAutoShapes(arrowsFor(allowed));
}

$('back').onclick = () => { show('picker'); renderList(); };
$('progress-back').onclick = $('back').onclick;
$('show-progress').onclick = () => { renderProgress(); show('progress'); };

function renderProgress() {
  const s = d.summary(progress);
  $('summary').replaceChildren(...['white', 'black'].map((c) => {
    const tr = document.createElement('tr');
    for (const v of [`As ${c}`, s[c].seen, s[c].learned, s[c].missed]) {
      tr.insertCell().textContent = v;
    }
    return tr;
  }));
  const weak = d.weakPositions(progress);
  if (!weak.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'No missed positions yet.';
    return $('weak').replaceChildren(li);
  }
  $('weak').replaceChildren(...weak.map((w) => {
    const { name, eco } = d.nameAt(tree, w.path);
    const color = d.sideToMove(w.path);
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = '<span><span class="name"></span><span class="line"></span></span><span class="eco"></span>';
    btn.querySelector('.name').textContent = name || 'Starting position';
    btn.querySelector('.line').textContent = `${d.formatLine(w.path) || 'First move'} · as ${color}`;
    btn.querySelector('.eco').textContent = `missed ${w.misses}× · box ${w.box}`;
    btn.title = 'Practice this position';
    // practicing a position means playing the side to move there
    btn.onclick = () => startDrill({ name: name || 'Starting position', eco, path: w.path }, color);
    li.append(btn);
    return li;
  }));
}
$('next').onclick = newLine;

renderList();
