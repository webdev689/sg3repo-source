// Shared with pickups, the market, the workbench and the extraction report.
import { isProtection, type Protection } from '../../../shared/crew/protection.ts';
import { isMelee, type MeleeId } from '../../../shared/crew/melee.ts';
import type { CargoItem } from '../../../shared/cargo.ts';
import { type ItemKey, type Part, isGoods, isPart, isSkin } from '../../../shared/crew/cargo.ts';
import { isThrowable, type Throwable } from '../../../shared/crew/supplies.ts';
import { gradeInk, lootColor, lootIcon } from '../platform/loot.ts';

/** Whether a thing has a grade, which is written beside its name. */
export const isGraded = (
  kind: CargoItem['kind'],
): kind is 'weapon' | 'medkit' | Throwable | Part | Protection | MeleeId =>
  kind === 'weapon' || kind === 'medkit' || isThrowable(kind) || isPart(kind) || isProtection(kind) || isMelee(kind);
/** A thing's colour in a hold or a pack: its grade's, or its kind's where it has no grade. */
export function cargoInk(kind: CargoItem['kind'], tier: number): string {
  if (isGraded(kind)) return gradeInk[tier] ?? gradeInk[0];
  if (kind === 'anomalous' || isSkin(kind)) return gradeInk[4];
  if (kind === 'highGrade') return gradeInk[3];
  if (kind === 'material') return 'var(--ice)';
  return isGoods(kind) || kind === 'repairTool' ? '#9baab9' : lootColor({ kind, tier });
}

export function cargoIcon(item: ItemKey, tier: number) {
  return lootIcon({ kind: item, tier });
}
