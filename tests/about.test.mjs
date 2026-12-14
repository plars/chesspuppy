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
