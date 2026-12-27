// What each of a commander's soldiers goes down with on every mission, and what of it was bought, once and for good.
import type { PersonalMarket } from './recruitRoster.ts';

/** As the rules read it of a commander's file (`Supplies`, crates/mission/src/haul.rs). */
export interface Supplies {
  /** The bigger pouch, for four Frags in place of two. */
  readonly pouch: boolean;
  readonly sling?: true;
  readonly case?: true;
  /** The best grade of Medpatch bought: 0 for the Common they start with, 1 Uncommon, 2 Rare. */
  readonly patch: 0 | 1 | 2;
}

export const suppliesOf = (market?: Pick<PersonalMarket, 'pouch' | 'patch' | 'case' | 'sling'>): Supplies => ({
  pouch: market?.pouch ?? false,
  patch: market?.patch ?? 0,
  ...(market?.sling && { sling: true }),
  ...(market?.case && { case: true }),
});

/** How many Frags and Medpatches one soldier goes down with. */
export const issueOf = (supplies: Supplies) => ({
  frags: (supplies.pouch ? 4 : 2) + Number(!!supplies.sling),
  patches: 3 + Number(!!supplies.case),
});

/** What a soldier's utility slot can hold, one of them at a time, by the name their file has it under. */
export const utilities = { medkit: 'Medical cartridge', repairTool: 'Repair Tool' } as const;
export type Utility = keyof typeof utilities;
export const isUtility = (value: unknown): value is Utility =>
  typeof value === 'string' && Object.hasOwn(utilities, value);
/** What is in it. Medpatches are everyone's who was given nothing else. */
export const utilityOf = ({ utility }: { readonly utility: string }): Utility =>
  utility === utilities.repairTool ? 'repairTool' : 'medkit';
