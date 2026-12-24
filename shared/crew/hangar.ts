// What stands in a vessel's hangar: the vehicles its commander has unlocked, by the ranks in their file. The accounts
// and the vessel's room pass it to whoever comes aboard as one number.

/** The Meerkat's types, each a piece of ordnance of its own, in the order they are shown. */
const meerkats = [
  { id: 'meerkatAuto', arms: 'auto' },
  { id: 'meerkatCannon', arms: 'cannon' },
  { id: 'meerkatLauncher', arms: 'launcher' },
] as const;

export interface Hangar {
  /** On the starboard lift. */
  readonly panther: boolean;
  /** On the port lift, by its gun. */
  readonly meerkat: (typeof meerkats)[number]['arms'] | null;
}

/** The hangar of a commander with `ranks`, as a number: 1 for the Panther, and 2 for each place down the Meerkats' list
 *  the one shown is, the one of the highest rank, or the first of those that share it. */
export function hangarOf(ranks: unknown): number {
  const rank = (id: string) => Number((ranks as Record<string, unknown> | null | undefined)?.[id]) || 0;
  const ranked = meerkats.map(({ id }) => rank(id));
  const best = Math.max(...ranked);
  return (rank('panther') > 0 ? 1 : 0) + 2 * (best > 0 ? ranked.indexOf(best) + 1 : 0);
}

export const parkedIn = (hangar = 0): Hangar => ({
  panther: (hangar & 1) === 1,
  meerkat: meerkats[(hangar >> 1) - 1]?.arms ?? null,
});
