// Recently practiced variations, for the Progress page. Pure logic: no DOM, no storage, no network.
//
// A list of { id, t, name, side, key, root, fill, weak }, newest first, one entry per variation and side (`id`),
// at most MAX. `key`: the variation's progress key (trick ones carry their prefix); `root`: the opening it was
// drilled from (a favorites-style key), to reopen it.

export const MAX = 10;

const isEntry = (e) => e && typeof e === 'object' && typeof e.id === 'string' && Number.isFinite(e.t)
  && typeof e.name === 'string' && (e.side === 'white' || e.side === 'black') && typeof e.key === 'string';

const tidy = (list) => list.filter(isEntry).sort((a, b) => b.t - a.t)
  .filter((e, i, all) => all.findIndex((x) => x.id === e.id) === i).slice(0, MAX);

/** The list with `entry` added on top (replacing an older run of the same variation). */
export const addRun = (list, entry) => tidy([entry, ...(list ?? [])]);

/** Both devices' lists combined: the newest run of each variation, newest first. */
export const mergeHistory = (a, b) => tidy([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]);

export const sameHistory = (a, b) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
