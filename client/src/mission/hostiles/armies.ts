// The armies of a fight between two factions, whose soldiers and falls are loaded before it is drawn.
import type { Army } from '../../rules/enemies.ts';
import { loadAftermath } from './aftermath.ts';
import { loadSoldiers } from './soldier.ts';

/** Loads every soldier of these factions, with their falls as the player's blood setting has them. */
export const loadArmies = (armies: readonly Army[], blood: boolean) =>
  Promise.all(armies.flatMap((army) => [loadSoldiers(army), loadAftermath(blood, army)]));
