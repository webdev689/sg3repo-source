// The armies of a fight between two factions, whose soldiers and falls are loaded before it is drawn.
import type { Army } from '../../rules/enemies.ts';
import { followBlood, loadAftermath } from './aftermath.ts';
import { loadSoldiers } from './soldier.ts';

/** Loads every soldier of these factions, with their falls as the player's blood setting has them, then starts on the
 *  falls' other looks. */
export async function loadArmies(armies: readonly Army[], blood: boolean): Promise<void> {
  await Promise.all(armies.flatMap((army) => [loadSoldiers(army), loadAftermath(blood, army)]));
  for (const army of armies) followBlood(blood, army);
}
