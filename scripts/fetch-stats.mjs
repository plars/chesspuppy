// Fetches how often each book move is played, from the lichess opening explorer, into data/stats.json.
// Shape: { "<position key: moves joined by spaces>": { "<san>": [games, whiteScorePercent] } }, book moves only.
// Games: lichess blitz/rapid/classical, players rated 1600-2200 (the club players a user will meet).
// Run: LICHESS_TOKEN=... node scripts/fetch-stats.mjs   (a token with no scopes; needed since 2025)
// Resumable: positions already in data/stats.json are skipped, and progress is saved as it goes.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { Chess } from '../vendor/chess.js';

const TREE = new URL('../data/tree.json', import.meta.url);
const OUT = new URL('../data/stats.json', import.meta.url);
const API = 'https://explorer.lichess.org/lichess?variant=standard&speeds=blitz,rapid,classical'
  + '&ratings=1600,1800,2000,2200&moves=40&topGames=0&recentGames=0&play=';

const token = process.env.LICHESS_TOKEN;
if (!token) throw new Error('LICHESS_TOKEN is not set');
const tree = JSON.parse(readFileSync(TREE));
const stats = existsSync(OUT) ? JSON.parse(readFileSync(OUT)) : {};
const save = () => writeFileSync(OUT, `${JSON.stringify(stats)}\n`);

const todo = [];
const walk = (node, sans, ucis) => {
  if (!node.c) return;
  todo.push({ node, key: sans.join(' '), ucis });
  const chess = new Chess();
  for (const san of sans) chess.move(san);
  for (const [san, kid] of Object.entries(node.c)) {
    const m = chess.move(san);
    walk(kid, [...sans, san], [...ucis, m.from + m.to + (m.promotion ?? '')]);
    chess.undo();
  }
};
walk(tree, [], []);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function explore(ucis) {
  for (;;) {
    const res = await fetch(API + ucis.join(','), { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 429) { console.log('rate limited: waiting a minute'); await sleep(61000); continue; }
    if (!res.ok) throw new Error(`explorer ${res.status} for ${ucis.join(',')}`);
    return res.json();
  }
}

let done = 0;
const left = todo.filter((t) => !(t.key in stats));
console.log(`${todo.length} positions, ${left.length} to fetch`);
for (const { node, key, ucis } of left) {
  const data = await explore(ucis);
  const row = {};
  for (const san of Object.keys(node.c)) {
    const m = data.moves.find((x) => x.san === san);
    const games = m ? m.white + m.draws + m.black : 0;
    row[san] = [games, games ? Math.round((100 * (m.white + m.draws / 2)) / games) : 50];
  }
  stats[key] = row;
  if (++done % 20 === 0) { save(); console.log(`${done}/${left.length}`); }
}
save();
console.log('done');
