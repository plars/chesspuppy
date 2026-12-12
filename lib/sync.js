// Pure merge logic for syncing progress between this browser and the account. No DOM, no network.

/** Per position, keep whichever copy was answered most recently (t = ms timestamp; missing = 0). */
export function mergeProgress(local, remote) {
  const out = { ...local };
  for (const [key, r] of Object.entries(remote ?? {})) {
    if (!out[key] || (r.t ?? 0) > (out[key].t ?? 0)) out[key] = r;
  }
  return out;
}

/** Number of positions where `a` differs from `b`: 0 means nothing to upload. */
export function countChanged(a, b) {
  let n = 0;
  for (const [key, e] of Object.entries(a)) {
    const o = b?.[key];
    if (!o || o.t !== e.t || o.box !== e.box || o.due !== e.due || o.misses !== e.misses) n++;
  }
  return n;
}

/** Settings are one unit: the more recently changed copy wins. */
export const mergeSettings = (local, remote) => ((remote?.t ?? 0) > (local?.t ?? 0) ? remote : local);
