export type { ArmoryChoice, ArmoryState, Foundry, BladeState } from '../../../shared/armory.ts';

// The original Claret and Rouge sheets predate the numbered optic slots.
export function viewKey(weapon: string, sight: number): string {
  if (weapon === 'Claret') return 'Claret' + sight;
  if (weapon === 'Rouge') return sight < 2 ? 'Rouge' + sight : 'Rouge';
  return sight ? weapon + sight : weapon;
}
