// What stands in a vessel's hangar: the vehicles its commander has unlocked, by the ranks in their file. The accounts
// and the vessel's room pass it to whoever comes aboard as one number.

/** Each frame’s guns or supplies, in the order shown when ranks tie. */
const panthers = [
  { id: 'panther', arms: 'roof' },
  { id: 'pantherSupply', arms: 'rack' },
] as const;
const meerkats = [
  { id: 'meerkatAuto', arms: 'auto' },
  { id: 'meerkatCannon', arms: 'cannon' },
  { id: 'meerkatLauncher', arms: 'launcher' },
] as const;
/** Stable order for the Mastiff’s mission slots, emblems and hangar gun bits. */
export const mastiffs = [
  { id: 'mastiff', arms: 'machine' },
  { id: 'mastiffAuto', arms: 'repeater' },
  { id: 'mastiffCannon', arms: 'siege' },
  { id: 'mastiffLauncher', arms: 'salvo' },
] as const;

export interface Hangar {
  /** On the starboard lift, by what it has. */
  readonly panther: (typeof panthers)[number]['arms'] | null;
  /** On the port lift, by its gun. */
  readonly meerkat: (typeof meerkats)[number]['arms'] | null;
  /** On the starboard lift, or the port lift if a Panther is there and there is no Meerkat. */
  readonly mastiff?: (typeof mastiffs)[number]['arms'];
}

/** The hangar of a commander with `ranks`, as a number: 1 for a Panther with its turret and 8 for one with its rack,
 *  and 2 for each place down the Meerkats' list. Bit 16 stands for a Mastiff. The following two bits pick its gun,
 *  so a hangar from before the other guns were issued still shows the machine gun. */
export function hangarOf(ranks: unknown): number {
  const rank = (id: string) => Number((ranks as Record<string, unknown> | null | undefined)?.[id]) || 0;
  /** Its place in the list, from 1, or 0 where the commander has none. */
  const shown = (types: readonly { readonly id: string }[]) => {
    const ranked = types.map(({ id }) => rank(id));
    const best = Math.max(...ranked);
    return { place: best > 0 ? ranked.indexOf(best) + 1 : 0, best };
  };
  const panther = shown(panthers);
  const port = 2 * shown(meerkats).place;
  const starboard = [0, 1, 8][panther.place]!;
  // If both lifts are taken, the Mastiff competes for the Panther's and wins a tie.
  const mastiff = shown(mastiffs);
  if (mastiff.place && (!port || mastiff.best >= panther.best))
    return 16 + 32 * (mastiff.place - 1) + (port || starboard);
  return port + starboard;
}

export const parkedIn = (hangar = 0): Hangar => ({
  panther: hangar & 8 ? 'rack' : hangar & 1 ? 'roof' : null,
  meerkat: meerkats[((hangar >> 1) & 3) - 1]?.arms ?? null,
  ...(hangar & 16 && { mastiff: mastiffs[(hangar >> 5) & 3]!.arms }),
});
