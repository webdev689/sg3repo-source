// The clock of a run, as those that say what changed on it between two ticks read it.

/** The most the rules tell of in one tick, seconds: what else changed in a longer one is past. */
export const TOLD = 0.5;
/** While the page catches up with a mission it came back to, it takes 4 seconds of it in each tick, and in the last
 *  what is left. */
const CAUGHT_UP = 4 - TOLD;

/** Whether a run at `t` does not go on from the tick at `last`: it began again, or more than `most` seconds of it went
 *  by while the page was away. */
export const brokenOff = (last: number, t: number, most = CAUGHT_UP): boolean => t < last || t > last + most;
