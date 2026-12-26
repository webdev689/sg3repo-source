// The clock of a run, as those that say what changed on it between two ticks read it.

/** The seconds of a mission the page takes in one tick while it catches up with one it came back to are 4. The rules
 *  tell of the last half second of such a tick at most, so what else changed in it is past. */
const CAUGHT_UP = 3.5;

/** Whether a run at `t` does not go on from the tick at `last`: it began again, or was away and is catching up. */
export const brokenOff = (last: number, t: number): boolean => t < last || t > last + CAUGHT_UP;
