export type { ArmoryChoice, ArmoryState, Foundry, BladeState } from '../../../shared/armory.ts';

// The original Claret and Rouge sheets predate the numbered optic slots.
export function viewKey(weapon: string, sight: number): string {
  if (weapon === 'Claret') return 'Claret' + sight;
  if (weapon === 'Rouge') return sight < 2 ? 'Rouge' + sight : 'Rouge';
  return sight ? weapon + sight : weapon;
}

// The two fire-control options for each R5 class are consecutive variants.
export function weaponClass(variant: number) {
  return ['rifle', 'lmg', 'sniper', 'shotgun', 'handgun'][variant >> 1]!;
}

// The weapon inspector and each wall mount read the same fitted sight names.
export function sightLabels(weapon: string, variant: number) {
  if (variant >= 8) return ['Irons'];
  if (weapon === 'Rouge') return ['Irons', '2× dot', 'Ruby 2.25×'];
  const aperture = ['Sentry', 'Barrage', 'Longwatch'].includes(weapon);
  const front = aperture ? 'Aperture' : weapon === 'Breacher' ? 'Ghost ring' : 'Irons';
  const glass =
    aperture || weapon === 'Breacher' ? '2× prism' : ['Oracle', 'Horizon'].includes(weapon) ? '2× optic' : '2× dot';
  return [front, 'Red dot', glass, ...(variant === 4 || variant === 5 ? ['2.25× sniper'] : [])];
}
