export type { ArmoryChoice, ArmoryState, Foundry, BladeState } from '../../../shared/armory.ts';

// The two fire-control options for each R5 class are consecutive variants.
export function weaponClass(variant: number) {
  return ['rifle', 'lmg', 'sniper', 'shotgun', 'handgun'][variant >> 1]!;
}

// The weapon inspector and each wall mount read the same fitted sight names.
export function sightLabels(weapon: string, variant: number) {
  if (variant >= 8) return ['Irons'];
  if (weapon === 'Rouge') return ['Irons', '2× dot', 'Ruby 2.25×'];
  const dorset = ['Sentry', 'Barrage', 'Longwatch', 'Breacher'].includes(weapon);
  const glass = dorset ? '2× prism' : ['Oracle', 'Horizon'].includes(weapon) ? '2× optic' : '2× dot';
  if (weapon === 'Longwatch') return ['2.25× sniper', 'Red dot', glass];
  const front = weapon === 'Breacher' ? 'Ghost ring' : dorset ? 'Aperture' : 'Irons';
  return [front, 'Red dot', glass, ...(variant === 4 || variant === 5 ? ['2.25× sniper'] : [])];
}
