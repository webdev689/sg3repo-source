import type { ArmoryChoice, WeaponSkin } from '../../../shared/armory.ts';
export type { ArmoryChoice, ArmoryState, Foundry, BladeState } from '../../../shared/armory.ts';

// The original Claret and Rouge sheets predate the numbered optic slots.
export function viewKey(weapon: string, sight: number): string {
  if (['Carmine', 'Equinox', 'Marshal', 'Undertow'].includes(weapon)) return weapon;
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

/** Resolve the authored R5 sheet. Modular sidearms and Rouge's dot use a separate sight overlay.
 * Rouge's legacy indices 1 and 2 point to its medium and long glass. */
export function artSight(arm?: ArmoryChoice): number {
  if (!arm) return 0;
  if (!arm.tuning || !arm.sight) return arm.sight;
  if (arm.variant >= 8) return 0;
  return arm.foundry === 'Crimson' && (arm.variant === 4 || arm.variant === 5) ? arm.sight - 1 : arm.sight;
}

export const glassNames = ['Irons', 'Red dot', 'Optic', 'Long range'] as const;
const palettes = {
  dusk: 'sepia(.75) saturate(2.2) hue-rotate(233deg) brightness(.89)',
  glacier: 'sepia(.72) saturate(1.95) hue-rotate(146deg) brightness(1.24)',
  solar: 'sepia(.93) saturate(2.7) hue-rotate(340deg) brightness(1.06)',
};
/** The same finish on the inventory image and the receiver. Arms use their own layer. */
export const skinFilter = (skin?: WeaponSkin): string => (skin ? palettes[skin] : 'none');
