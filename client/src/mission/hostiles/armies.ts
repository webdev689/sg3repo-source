// The armies of a fight between two factions, whose soldiers and falls are loaded before it is drawn, and let go once
// another mission is on: each is tens of megabytes of memory.
import type { Sides, FieldOrder } from '../../../../shared/war/cause.ts';
import { FACTIONS } from '../../../../shared/war/war.ts';
import type { Army } from '../../rules/enemies.ts';
import { loadBadge } from '../insignia.ts';
import { dropAftermath, followBlood, loadAftermath } from './aftermath.ts';
import { dropSoldiers, loadSoldiers } from './soldier.ts';

/** Loads every soldier of these factions, with their falls as the player's blood setting has them, then starts on the
 *  falls' other looks. */
export async function loadArmies(armies: readonly Army[], blood: boolean): Promise<void> {
  await Promise.all(armies.flatMap((army) => [loadSoldiers(army), loadAftermath(blood, army), loadBadge(army)]));
  for (const army of armies) followBlood(blood, army);
}

/** Lets go of every army but Dorset's, whose soldiers stand in for any other's, and those of a fight's `sides`. */
export function keepArmies(sides?: Sides | FieldOrder): void {
  for (const army of FACTIONS) {
    if (['Dorset', sides?.ours, sides && 'theirs' in sides ? sides.theirs : undefined].includes(army)) continue;
    dropSoldiers(army);
    dropAftermath(army);
  }
}
