/** How long after the page last reloaded itself it may again, milliseconds, and where its session keeps when that was:
 *  a device lost at every start would otherwise reload the page for good. */
const RELOAD_EVERY_MS = 60_000;
const RELOADED_AT = 'stargrim.reloadedAt';

/** The page's session store, as the limit uses it. */
export type SessionKept = Pick<Storage, 'getItem' | 'setItem'>;

/** Whether the page may reload itself at `now` (milliseconds): never within a minute of the last time, as `session()`
 *  keeps it. A page that keeps nothing (the browser refuses its storage, which throws on reaching it) never reloads
 *  itself. Kept as it is allowed. */
export function reloadAllowed(session: () => SessionKept, now: number): boolean {
  try {
    const kept = session();
    const last = Number(kept.getItem(RELOADED_AT) ?? Number.NEGATIVE_INFINITY);
    if (now - last < RELOAD_EVERY_MS) return false;
    kept.setItem(RELOADED_AT, String(now));
    return true;
  } catch {
    return false;
  }
}
