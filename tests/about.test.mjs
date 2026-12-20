import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as d from '../lib/drill.js';
import { ABOUT } from '../lib/about.js';

test('every opening family on the picker has a blurb, and every blurb matches a family', () => {
  const tree = JSON.parse(readFileSync(new URL('../data/tree.json', import.meta.url)));
  const families = d.groupOpenings(d.listOpenings(tree)).map((g) => g.name);
  assert.deepEqual(families.filter((f) => !ABOUT[f]), [], 'families without a blurb');
  assert.deepEqual(Object.keys(ABOUT).filter((k) => !families.includes(k)), [], 'blurbs for unknown families');
});

// Per-variation background (data/about/<family slug>.json, { full variation name: text }).
const dir = new URL('../data/about/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', dir)));
const groups = d.groupOpenings(d.listOpenings(JSON.parse(readFileSync(new URL('../data/tree.json', import.meta.url)))));

test('variation about: the index matches the files, and a family with a file covers every variation', async () => {
  const { slugOf } = await import('../lib/notes.js');
  const { readdirSync } = await import('node:fs');
  const files = readdirSync(dir).filter((f) => f !== 'index.json').map((f) => f.replace(/\.json$/, '')).sort();
  assert.deepEqual([...index].sort(), files, 'index.json lists exactly the files');
  for (const slug of index) {
    const g = groups.find((x) => slugOf(x.name) === slug);
    assert.ok(g, `${slug}: no such family`);
    const all = JSON.parse(readFileSync(new URL(`${slug}.json`, dir)));
    const names = g.variations.map((v) => v.name).filter((n) => n !== g.name); // the family's own name shows only the family text
    assert.deepEqual(names.filter((n) => !all[n]), [], `${slug}: variations without text`);
    assert.deepEqual(Object.keys(all).filter((n) => !names.includes(n)), [], `${slug}: text for unknown variations`);
    for (const [n, t] of Object.entries(all)) {
      assert.ok(t.length >= 60 && t.length <= 360, `${n}: text is ${t.length} characters (60-360)`);
      assert.ok(!t.includes('?'), `${n}: no question marks`);
    }
  }
});
