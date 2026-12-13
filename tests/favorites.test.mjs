import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fav from '../lib/favorites.js';

test('star, unstar and list favorites, newest first', () => {
  let f = {};
  f = fav.setFavorite(f, 'e4 c5', true, 10);
  f = fav.setFavorite(f, 'd4 d5 c4', true, 20);
  f = fav.setFavorite(f, 'e4 e5', true, 30);
  f = fav.setFavorite(f, 'e4 e5', false, 40);
  assert.deepEqual(fav.favoriteKeys(f), ['d4 d5 c4', 'e4 c5']);
  assert.equal(fav.isFavorite(f, 'e4 c5'), true);
  assert.equal(fav.isFavorite(f, 'e4 e5'), false);
  assert.deepEqual(fav.favoriteKeys(undefined), []);
});

test('merge keeps the latest star or unstar per opening', () => {
  const local = { a: { on: true, t: 5 }, b: { on: true, t: 5 } };
  const remote = { a: { on: false, t: 9 }, b: { on: false, t: 1 }, c: { on: true, t: 3 }, junk: 'x' };
  const m = fav.mergeFavorites(local, remote);
  assert.deepEqual(fav.favoriteKeys(m).sort(), ['b', 'c']); // a unstarred later elsewhere; b's unstar is older
  assert.equal(m.junk, undefined);
  assert.deepEqual(fav.mergeFavorites(local, undefined), local);
  assert.ok(fav.sameFavorites(local, { ...local }));
  assert.ok(!fav.sameFavorites(m, local));
  assert.ok(!fav.sameFavorites(local, undefined));
  assert.ok(fav.sameFavorites({}, undefined));
});

test('backups include favorites and old progress-only files still import', () => {
  const progress = { 'e4': { box: 1, due: 2, misses: 0, t: 3 } };
  const favorites = { 'e4 c5': { on: true, t: 1 } };
  assert.deepEqual(fav.parseBackup(JSON.parse(JSON.stringify(fav.makeBackup(progress, favorites)))), { progress, favorites });
  assert.deepEqual(fav.parseBackup(progress), { progress, favorites: undefined });
  assert.deepEqual(fav.parseBackup({}), { progress: {}, favorites: undefined });
  assert.throws(() => fav.parseBackup([1]));
  assert.throws(() => fav.parseBackup({ chesspuppy: 1, progress, favorites: { x: { on: 'yes', t: 1 } } }));
  assert.throws(() => fav.parseBackup({ a: { box: 'x' } }));
});
