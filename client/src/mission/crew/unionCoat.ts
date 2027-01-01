// Union service dress is cut on the Deep Reach longcoat. Torso rows, cuffs
// and turnbacks belong to the garment, so the rifle, limbs and a changing
// profile can cover the embroidery just as they cover any other stitching.
import { courtCut } from '../../../../shared/crew/look.ts';
import type { Sigil } from '../../../../shared/union/types.ts';
import { sigilColors, sigilGrid } from '../../platform/unionSigil.ts';
import type { Garment } from './attire.ts';
import { courtWear } from './courtWear.ts';
import { colour, palette } from './militia.ts';

const seam = palette('0e1824 12202e 203748 29495c 436576 648696 96b6c3 c1dada');
const brass = palette('523521 754b29 a57342 d3a465 f4d18d fff3c4');

export function unionCoat(mark: Sigil): Garment {
  const cut = courtWear[courtCut.reach]!;
  const grid = sigilGrid(mark);
  const inks = sigilColors(mark);
  const thread = [
    0,
    ...palette(
      inks
        .slice(1)
        .map((ink) => ink.slice(1))
        .join(' '),
    ),
  ];
  const enamel = thread[2]!;
  const inlay = mark.pattern ? thread[6]! : enamel;
  // Reflect the chosen metal along raised piping on both cuffs, even in a
  // profile view where the chest and back are hidden. Keep the original gold.
  const braid = mark.metal ? [1, 7, 4, 8, 3, 5].map((index) => thread[index]!) : brass;
  // Sample the full approved stencil once per outfit, never once per frame.
  const embroidery = (size: number) => {
    const sample = (i: number) => Math.floor(((i + 0.5) * 19) / size);
    return Uint32Array.from(
      { length: size * size },
      (_, index) => thread[Number(grid[sample(Math.floor(index / size))]![sample(index % size)])]!,
    );
  };
  const chest = embroidery(9),
    back = embroidery(11);
  return {
    ...cut,
    suit: seam,
    lining: braid,
    jacket(x, y, front, tone, fold) {
      const edge = Math.abs(x);
      if (front && edge <= 4 && y >= 28 && y <= 36) {
        const stitch = chest[(y - 28) * 9 + x + 4];
        if (stitch) return stitch;
      }
      if (!front && edge <= 5 && y >= 28 && y <= 38) {
        // Reverse the local X axis so a directional device reads upright from aft.
        const stitch = back[(y - 28) * 11 + 5 - x];
        if (stitch) return stitch;
      }
      const shade = tone + fold;
      if (y <= 26 || y === 40 || y === 41) return cut.jacket(x, y, front, tone, fold);
      if (y === 51) return inlay;
      if (y === 27 || (edge === 6 && y < 39)) return enamel;
      if (y === 39 || (edge === 5 && y >= 42) || y === 52) return colour(braid, shade - 0.7);
      if (y >= 42 && edge < 2) return cut.jacket(x, y, front, tone, fold);
      return colour(seam, shade - (edge > 6 ? 1.2 : 0.3));
    },
    sleeve: (side, row, across, tone, skin) =>
      row === 4 ? enamel : row === 5 ? colour(braid, tone - 1) : cut.sleeve(side, row, across, tone, skin),
    forearm: (side, row, across, tone, skin) =>
      row === 6 ? inlay : row === 7 ? colour(braid, tone - 1) : cut.forearm(side, row, across, tone, skin),
  };
}
