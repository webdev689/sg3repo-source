// What a mission pays, by its difficulty from Easy to Grim. The ground's makers lay what there is to find,
// the mission's room works out the Credits, and the page tells both.

import { currencyStackLimit, type currencies } from './loot.ts';

const credits = [80, 100, 140, 200, 320] as const;
// A single room can return four packs of at most 8 × 8 cells, plus the Credit stipend.
// Keep this guard independent of the commander's accumulated earnings.
const fieldMost = 4 * 8 * 8 * currencyStackLimit;
const paidMost = fieldMost + Math.max(...credits);
export const validMissionPay = (kind: (typeof currencies)[number], value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= (kind === 'credits' ? paidMost : fieldMost);

const alloy = [8, 10, 16, 22, 24] as const;
/** How much lies in one place, and how many places the ground has for Shards. The rules leave them at one of the two on
 *  one mission in four (`spoils.rs`). */
export const pile = { alloy: 2, shards: 10, weapon: 1 } as const;
const hidden = 2;

export type FindKind = keyof typeof pile;
/** The order matches the ground reader in spoils.rs. */
export const containers = ['locker', 'desk', 'cabinet', 'crate', 'satchel', 'safe'] as const;
export type Container = (typeof containers)[number];
// Ordered with spoils/search.rs. The room decides what actually fits, on the first successful search.
export const caches = ['medical', 'engineering', 'survey', 'stores', 'watch', 'vault', 'hold'] as const;
/** A loose item or a search position in front of a furnished container. */
export interface Find {
  readonly cache?: (typeof caches)[number];
  readonly kind: FindKind;
  readonly container?: Container;
  readonly yaw?: number;
  /** Fixed fittings use the absolute height of the floor, its zero-based number and the land solid's index. */
  readonly y?: number;
  readonly storey?: number;
  readonly solid?: number;
  readonly count: number;
  readonly x: number;
  readonly z: number;
}

/** How many places on a mission's ground hold each. */
export const findsAt = (level: number): Record<FindKind, number> => ({
  alloy: (alloy[level] ?? 0) / pile.alloy,
  shards: hidden,
  weapon: 2 + Math.floor(level / 2),
});

/** What each player is paid: the mission's Credits once somebody is out with its work done, and a quarter of them once
 *  its work is done and nobody is. */
export function creditsFor(level: number, { primary, won }: { readonly primary: boolean; readonly won: boolean }) {
  return primary ? (credits[level] ?? 0) / (won ? 1 : 4) : 0;
}
