// What each of a commander's soldiers goes down with on every mission, and what of it was bought, once and for good.
import type { PersonalMarket } from './recruitRoster.ts';

/** As the rules read it of a commander's file (`Supplies`, crates/mission/src/haul.rs). */
export interface Supplies {
  /** The bigger pouch, for four Frags in place of two. */
  readonly pouch: boolean;
  /** The best grade of Medpatch bought: 0 for the Common they start with, 1 Uncommon, 2 Rare. */
  readonly patch: 0 | 1 | 2;
}

export const suppliesOf = (market?: Pick<PersonalMarket, 'pouch' | 'patch'>): Supplies => ({
  pouch: market?.pouch ?? false,
  patch: market?.patch ?? 0,
});

/** How many Frags and Medpatches one soldier goes down with. */
export const issueOf = ({ pouch }: Supplies) => ({ frags: pouch ? 4 : 2, patches: 3 });
