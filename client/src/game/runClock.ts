// The clock of a run, as those that say what changed on it between two ticks read it.

/** The seconds of a mission the page takes in one tick while it catches up with one it came back to are 4. The rules
 *  say nothing of what happened in such a tick, and of a shorter gap they do. */
const CAUGHT_UP = 3.5;

/** Whether a run at `t` does not go on from the tick at `last`: it began again, or was away and is catching up. */
export const brokenOff = (last: number, t: number): boolean => t < last || t > last + CAUGHT_UP;
