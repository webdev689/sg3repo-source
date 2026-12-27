import type { ArmoryChoice, WeaponSkin } from '../../../shared/armory.ts';
export type { ArmoryChoice, ArmoryState, Foundry, BladeState } from '../../../shared/armory.ts';

// The two fire-control options for each R5 class are consecutive variants.
export function weaponClass(variant: number) {
  return ['rifle', 'lmg', 'sniper', 'shotgun', 'handgun'][variant >> 1]!;
}

// The weapon inspector and each wall mount read the same fitted sight names.
export function sightLabels(weapon: string, variant: number) {
  if (variant >= 8) return [projected];
  if (weapon === 'Rouge') return ['Irons', '2× dot', 'Ruby 2.25×'];
  const dorset = ['Sentry', 'Barrage', 'Longwatch', 'Breacher'].includes(weapon);
  const glass = dorset ? '2× prism' : ['Oracle', 'Horizon'].includes(weapon) ? '2× optic' : '2× dot';
  if (weapon === 'Longwatch') return ['2.25× sniper', 'Red dot', glass];
  const front = weapon === 'Breacher' ? 'Ghost ring' : dorset ? 'Aperture' : 'Irons';
  return [front, 'Red dot', glass, ...(variant === 4 || variant === 5 ? ['2.25× sniper'] : [])];
}

/** The gun's own drawing for the sight fitted.
 * Rouge's drawings are its irons, medium glass, long glass and dot, and Longwatch's first carries its scope. */
export function artSight(arm?: ArmoryChoice): number {
  if (!arm) return 0;
  if (!arm.tuning || !arm.sight) return arm.sight;
  if (arm.foundry === 'Dorset' && arm.sight === 3) return 0;
  return arm.foundry === 'Crimson' && (arm.variant === 4 || arm.variant === 5) ? arm.sight - 1 || 3 : arm.sight;
}

const projected = 'Projected sight';
const glass = ['Irons', 'Red dot', 'Optic', 'Long range'] as const;
const pistolGlass = [projected, 'Red dot', 'Optic'] as const;
export const glassNames = (variant: number) => (variant >= 8 ? pistolGlass : glass);
const palettes = {
  dusk: 'sepia(.75) saturate(2.2) hue-rotate(233deg) brightness(.89)',
  glacier: 'sepia(.72) saturate(1.95) hue-rotate(146deg) brightness(1.24)',
  solar: 'sepia(.93) saturate(2.7) hue-rotate(340deg) brightness(1.06)',
};
/** The same finish on the inventory image and the receiver. Arms use their own layer. */
export const skinFilter = (skin?: WeaponSkin): string => (skin ? palettes[skin] : 'none');
