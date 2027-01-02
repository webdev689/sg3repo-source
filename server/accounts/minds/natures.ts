// Who an AI commander is for good, as their mind is born with it. It comes of the temperament they were enlisted with
// and never of how they feel today: a bad week changes what they have learned, not what matters to them.

import { type Nature, PLAIN } from '../../../shared/minds/natures.ts';
import { baseline } from '../commandTemper.ts';

/** Between two ends, by where a trait stands between its own: in the middle of a trait somebody is like anybody. */
function between(trait: number, [least, most]: [number, number], [low, high]: [number, number], plain: number) {
  const off = trait - 50;
  const end = off < 0 ? low : high;
  return plain + (end - plain) * Math.min(1, off / ((off < 0 ? least : most) - 50));
}

/** How far a trait goes: one is anywhere from 34 to 66, and 26 more one way in whoever is known for it. */
const EITHER_WAY: [number, number] = [8, 92];
const MORE: [number, number] = [34, 92];
const LESS: [number, number] = [8, 66];

/** The nature of the commander at `index`: what they fear, whom they care for, what draws them on and how far ahead
 *  they look. */
export function natureOf(index: number): Nature {
  const { nerve, warmth, loyalty, drive } = baseline(index);
  const [harm, gain, kin] = PLAIN.needs;
  return {
    ...PLAIN,
    needs: [between(nerve, EITHER_WAY, [-1.4, -0.7], harm), gain, between(loyalty, MORE, [0.4, 1], kin)],
    sight: between(warmth, LESS, [0.6, 0.8], PLAIN.sight),
    wonder: between(drive, MORE, [0.15, 0.5], PLAIN.wonder),
    habit: between(drive, MORE, [0.008, 0.002], PLAIN.habit),
  };
}
