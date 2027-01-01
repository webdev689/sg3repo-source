// Metal in the older HipFire and Traversal rigs was drawn before the armory's R5 palettes.
// Only use exact receiver and barrel colours from that gun's native unlit poses. A match must
// also be exposed by the atlas depth pass, outside clothes, hands, head and effects.
import { fieldSkins, FOUNDRY_MODELS, type MovingSkin, type WeaponSkin } from '../../../../shared/armory.ts';
import { skinned } from '../../platform/armory.ts';
import { metalColour, metalKeys } from '../../platform/weaponEnamel.ts';
import { movingMetal } from '../../platform/weaponMotion.ts';
import { palette } from '../../platform/cloth.ts';
import type { FieldCell } from './fieldAtlas.ts';

export type Coatings = Map<WeaponSkin | undefined, Map<number, number>>;
const finishes = new Map<string, Coatings>();
const rifles = {
  Crimson: '1a1d26 2c323f 3f4754 68727e',
  Dorset: '10121c 181a26 222533 303442 404452 525566 545967 878e9b 696f7c a5adba 494e5d 373b4b',
  Jovian: '101624 202937 354154 505e71 707f93 9ba7b7 c4cbd0',
  Saturnian:
    '10151f 131823 151b27 181e2b 1a212f 1d2433 202736 222a3a 252d3d 293142 2c3547 30394b 333d50 3c485d 404d64 44526a 48596e 4c5a72 54627a',
};
// The powered Boost Pack shares seven colours with Horizon. While both appear in one flattened
// clip, take only the rifle's second steel ramp, absent from every unarmed Boost Pack frame.
const horizon = '93a4b7 8091a8 48596e 5b6b81 3c4a60';
function native(ramp: string): Coatings {
  const keys = palette(ramp);
  const table: Coatings = new Map();
  for (const finish of [undefined, ...fieldSkins])
    table.set(finish, new Map(keys.map((key) => [key, finish ? skinned(key, finish) >>> 0 : key])));
  return table;
}
const boost = native(horizon);
for (const [maker, foundry] of (['Dorset', 'Crimson', 'Jovian', 'Saturnian'] as const).entries()) {
  finishes.set(foundry, native(rifles[foundry] + (foundry === 'Jovian' ? ' ' + horizon : '')));
  // Only the fitted model's three ramps are eligible. Staged R5 sheets have native colours,
  // while regenerated solids already carry the display palette.
  const keys = [0, 1, 2].flatMap((k) => metalKeys(maker * 3 + k));
  const coatings: Coatings = new Map();
  for (const finish of [undefined, ...fieldSkins]) {
    const colours = new Map<number, number>();
    for (const key of keys) {
      const colour = metalColour(key, finish);
      colours.set(key, colour);
      colours.set(metalColour(key), colour);
    }
    coatings.set(finish, colours);
  }
  for (const model of FOUNDRY_MODELS[foundry]) finishes.set(model, coatings);
}

export function coatingsFor(gun: string, powered = false) {
  return powered && gun === 'Jovian' ? boost : finishes.get(gun);
}

/** Anchor the pattern to the barrel so the light rides the weapon through gait and recoil.
 * Keep only this pose's uncovered metal, always starting from its uncoated colours. */
export function coat(cell: FieldCell, moving: MovingSkin | undefined, plate: number[] | undefined, phase: number) {
  if (!moving || !plate?.length) return cell;
  const { pixels, muzzle } = cell;
  let last = -1;
  cell.repaint = (next) => {
    if (last === next) return false;
    let changed = false;
    for (let i = 0; i < plate.length; i += 2) {
      const dst = plate[i]!;
      const x = (dst % 96) - muzzle[0],
        y = Math.floor(dst / 96) - muzzle[1];
      const colour = movingMetal(plate[i + 1]!, moving, 3 * x, 3 * y, next);
      if (pixels[dst] !== colour) {
        pixels[dst] = colour;
        changed = true;
      }
    }
    last = next;
    return changed;
  };
  cell.repaint(phase);
  return cell;
}
