import { movingMetal } from './weaponMotion.ts';
import { isMovingSkin, type ArmoryChoice, type Foundry, type WeaponSkin } from '../../../shared/armory.ts';
export type { ArmoryChoice, ArmoryState, Foundry, BladeState } from '../../../shared/armory.ts';

/** The soldier's fitted weapon supplies the blade's light and sound, even with ordnance in hand. */
export function bladeFoundry(
  { armory, gun }: { armory?: { foundry: Foundry }; gun: string | null },
  fallback: Foundry = 'Crimson',
): Foundry {
  return (
    armory?.foundry ??
    (gun === 'Crimson' || gun === 'Dorset' || gun === 'Saturnian' || gun === 'Jovian' ? gun : fallback)
  );
}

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
/** Each finish: its sepia, how strong its colours are, how far round their hue is turned, and how bright they are. */
const palettes = {
  dusk: [0.75, 2.2, 233, 0.89],
  glacier: [0.72, 1.95, 146, 1.24],
  solar: [0.93, 2.7, 340, 1.06],
} as const;
const light = [0.213, 0.715, 0.072];
const brown = [0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131];
const round = [-0.213, -0.715, 0.928, 0.143, 0.14, -0.283, -0.787, 0.715, 0.072];
/** The four filters as the browser works them out, the three rows of each in turn. */
function filters([sepia, strong, turn, bright]: (typeof palettes)[keyof typeof palettes]) {
  const angle = (turn * Math.PI) / 180;
  const each = (cell: (own: number, grey: number, i: number) => number) =>
    [...brown.keys()].map((i) => cell(i % 4 ? 0 : 1, light[i % 3]!, i));
  return [
    each((own, _grey, i) => own + sepia * (brown[i]! - own)),
    each((own, grey) => grey + strong * (own - grey)),
    each((own, grey, i) => grey + Math.cos(angle) * (own - grey) + Math.sin(angle) * round[i]!),
    each((own) => own * bright),
  ];
}
const steps = { dusk: filters(palettes.dusk), glacier: filters(palettes.glacier), solar: filters(palettes.solar) };
const whole = (part: number) => Math.min(255, Math.max(0, part));
/** A pixel, red in its lowest byte, as the page's own pictures show it in `skin`. It stays as clear as it was. */
export function skinned(pixel: number, skin: WeaponSkin, x = 0, y = 0, step = 0): number {
  if (isMovingSkin(skin)) return movingMetal(pixel, skin, x, y, step);
  let red = pixel & 255,
    green = (pixel >>> 8) & 255,
    blue = (pixel >>> 16) & 255;
  for (const step of steps[skin]) {
    const row = (i: number) => whole(step[i]! * red + step[i + 1]! * green + step[i + 2]! * blue);
    [red, green, blue] = [row(0), row(3), row(6)];
  }
  return (pixel & 0xff000000) | (Math.round(blue) << 16) | (Math.round(green) << 8) | Math.round(red);
}
