// Which buildings the eye can look into. The rooms of each are dressed in a batch of its own and stay so until the eye
// is well past, so a step aside and back makes nothing again.

/** Gives each building near the eye a number for as long as it is near, always the lowest that is free. A batch goes by
 *  that number, so what is kept for the rooms never grows with the walk. */
export function nearRooms() {
  const held: (string | undefined)[] = [];
  return {
    /** The number `of` holds, or -1. */
    at: (of: string) => held.indexOf(of),
    /** Looks again at `of`, `gap` metres off: near within `near`, it stays so to `away`. `may` can put it off. */
    see(of: string, gap: number, near: number, away: number, may = () => true) {
      const at = held.indexOf(of);
      if (gap < (at < 0 ? near : away) === at >= 0 || !may()) return;
      if (at >= 0) held[at] = undefined;
      else held[held.includes(undefined) ? held.indexOf(undefined) : held.length] = of;
    },
  };
}
