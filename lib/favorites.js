// Favorite openings and backup files. Pure logic: no DOM, no storage, no network.
//
// Favorites are kept per opening as { "<moves>": { on, t } } (key = the opening's move path, as in
// progress). Unfavoriting keeps the entry with on: false so a sync can't bring it back from an older copy.

/** Keys of the favorited openings, most recently starred first. */
export const favoriteKeys = (favs) =>
  Object.entries(favs ?? {}).filter(([, f]) => f?.on).sort((a, b) => (b[1].t ?? 0) - (a[1].t ?? 0)).map(([k]) => k);

export const isFavorite = (favs, key) => !!favs?.[key]?.on;

/** Star or unstar one opening; returns a new object. */
export const setFavorite = (favs, key, on, now) => ({ ...favs, [key]: { on: !!on, t: now } });

/** Per opening, the most recent star/unstar wins. */
export function mergeFavorites(local, remote) {
  const out = { ...(local ?? {}) };
  for (const [key, r] of Object.entries(remote ?? {})) {
    if (!isEntry(r)) continue;
    if (!out[key] || (r.t ?? 0) > (out[key].t ?? 0)) out[key] = r;
  }
  return out;
}

/** True when the two copies hold the same stars and timestamps. */
export function sameFavorites(a, b) {
  const ka = Object.keys(a ?? {}), kb = Object.keys(b ?? {});
  return ka.length === kb.length && ka.every((k) => b[k] && b[k].on === a[k].on && b[k].t === a[k].t);
}

const isEntry = (f) => f && typeof f === 'object' && typeof f.on === 'boolean' && Number.isFinite(f.t);
const isProgress = (p) => p && typeof p === 'object' && !Array.isArray(p) &&
  Object.values(p).every((v) => Number.isInteger(v?.box) && Number.isFinite(v?.due));

/** The export file: progress plus favorites. */
export const makeBackup = (progress, favorites) => ({ chesspuppy: 1, progress, favorites });

/**
 * Read an export file. Accepts the current format and the older progress-only one.
 * Returns { progress, favorites } (favorites undefined for old files); throws if it isn't ours.
 */
export function parseBackup(data) {
  if (data && typeof data === 'object' && data.chesspuppy === 1) {
    const favs = data.favorites ?? {};
    const okFavs = favs && typeof favs === 'object' && !Array.isArray(favs) && Object.values(favs).every(isEntry);
    if (!isProgress(data.progress) || !okFavs) throw new Error('not a ChessPuppy backup');
    return { progress: data.progress, favorites: favs };
  }
  if (isProgress(data)) return { progress: data, favorites: undefined };
  throw new Error('not a progress file');
}
