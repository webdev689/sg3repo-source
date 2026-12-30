// What a soldier wears: a look of his class, by the run's seed and his spawn number, so it holds in replay and death.
import type { Army, SoldierClass, SoldierState } from '../../rules/enemies.ts';
import { mix } from './appearance.ts';

/** Each class's rows in `tools/stargrim/soldier-looks.tsv`, the order every pack of soldiers keeps. */
export const looks: Readonly<Record<SoldierClass, readonly number[]>> = { light: [0, 1, 2], heavy: [3, 4], scout: [5] };
export const LOOKS = 6;
/** The takes each army's falls were baked in: the soldiers met most often fall in more than one. */
export const TAKES: Readonly<Record<Army, number>> = { Crimson: 1, Jovian: 1, Saturnian: 1, Dorset: 3 };
let run = 0;

export function beginSoldiers(seed: number) {
  run = mix(seed ^ 0x2f6b1d95);
}

/** Also used for unnamed soldiers operating an army vehicle. */
export const soldierSeed = (id: number) => mix(run ^ id);

export function soldierLook(id: number, rifle?: Pick<NonNullable<SoldierState['rifle']>, 'class'>): number {
  const worn = looks[rifle?.class ?? 'light'];
  return worn[soldierSeed(id) % worn.length]!;
}
