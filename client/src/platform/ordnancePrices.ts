// Operations sells the pieces in the mission catalogue. Keep the price list separate
// from that catalogue, which the sound bench also uses to identify strikes.
import { RANK_ALLOY as schedule, type Ordnance } from './ordnance.ts';

/** Only the prices for ranks two through four are common to all pieces. */
export const RANK_ALLOY = [schedule[1], schedule[2], schedule[3]] as const;

const unlocks = new Map<string, number>([
  ['pack', 10],
  ['flamethrower', 15],
  ['pantherSupply', 15],
  ['lobber', 20],
  ['panther', 20],
  ['strafe', 20],
  ['meerkatAuto', 25],
  ['meerkatCannon', 25],
  ['meerkatLauncher', 25],
  ['mastiff', 25],
  ['mastiffAuto', 25],
  ['mastiffCannon', 25],
  ['mastiffLauncher', 25],
  ['barrage', 25],
  ['beam', 30],
  ['walking', 30],
  ['railcannon', 30],
]);

/** A new item must have an explicit price before Operations can sell it. */
export function unlockAlloy(piece: Ordnance): number {
  if (piece.issued || !piece.ranks.length) return 0;
  const price = unlocks.get(piece.id);
  if (price === undefined) throw new Error('Missing Alloy price for ' + piece.id);
  return price;
}
