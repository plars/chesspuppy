// Daily streaks from a small activity log: { "YYYY-MM-DD": moves played that day } in the player's local time.

/** Local calendar day of a timestamp, e.g. "2026-12-14". */
export function dayKey(ms) {
  const t = new Date(ms);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

/** The day before/after `key` (n days; negative goes back), via local noon so DST shifts can't skip a day. */
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n, 12).getTime());
}

/** One more move played on the day of `now`. */
export const bump = (days, now) => ({ ...days, [dayKey(now)]: (days[dayKey(now)] ?? 0) + 1 });

/** Two devices' logs combined: per day, the larger count (each device counts its own moves). */
export function mergeDays(a = {}, b = {}) {
  const out = { ...a };
  for (const [k, n] of Object.entries(b)) if (Number.isInteger(n) && n > (out[k] ?? 0)) out[k] = n;
  return out;
}
export const sameDays = (a = {}, b = {}) =>
  Object.keys(a).length === Object.keys(b ?? {}).length && Object.entries(a).every(([k, n]) => b[k] === n);

/** Starting log for players from before streaks: each position counts on the day it was last played. */
export function seedFromProgress(progress) {
  const days = {};
  for (const e of Object.values(progress)) if (e.t) days[dayKey(e.t)] = (days[dayKey(e.t)] ?? 0) + 1;
  return days;
}

/**
 * current: days in a row with play, ending today, or ending yesterday if nothing yet today (still alive).
 * best: the longest run ever. today: whether anything was played today.
 */
export function streaks(days, now) {
  const today = dayKey(now);
  const played = (k) => (days[k] ?? 0) > 0;
  let current = 0;
  for (let k = played(today) ? today : addDays(today, -1); played(k); k = addDays(k, -1)) current++;
  let best = 0, run = 0, prev;
  for (const k of Object.keys(days).filter(played).sort()) {
    run = prev && addDays(prev, 1) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return { current, best: Math.max(best, current), today: played(today) };
}
