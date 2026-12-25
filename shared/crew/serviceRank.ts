// Shared by Sol Court, mission debrief, save validation, the HUD and Starfarer ID.
export const rankNames = ['Recruit', 'Trooper', 'Corporal', 'Sergeant', 'Veteran'] as const;
export const serviceThresholds = [0, 10, 30, 60, 100] as const;
export type SoldierRank = 0 | 1 | 2 | 3 | 4;

export function rankForService(points = 0): SoldierRank {
  if (!Number.isSafeInteger(points) || points > 0xffffffff || points < 0) return 0;
  for (const rank of [4, 3, 2, 1] as const) if (points >= serviceThresholds[rank]) return rank;
  return 0;
}

/** Only settled service points advance rank. A completed tier is full at Veteran. */
export function serviceProgress(points: number) {
  const rank = rankForService(points),
    floor = serviceThresholds[rank];
  const target = serviceThresholds[rank + 1],
    next = rankNames[rank + 1];
  const span = target === undefined ? 1 : target - floor;
  const earned = target === undefined ? span : points - floor;
  return { rank, floor, target, next, span, earned, remaining: span - earned };
}

export function trainingSlots(points: number) {
  return Number(points >= serviceThresholds[2]) + Number(points >= serviceThresholds[4]);
}
