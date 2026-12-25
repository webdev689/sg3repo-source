// What the films aboard the vessel sound like: its drives from space, the boots of the two who are left on an empty
// deck, the marks over the table, and the last salute.
import type { HeldSound } from '../../platform/strikeSounds.ts';
import type { FilmSound } from './filmSound.ts';
import { ease } from './shared.ts';
import { ABOARD, KNOWN, MARKS, SALUTE, WALKS } from './vesselClock.ts';

/** The seconds between two steps of a walk (`rig.timing.walk`, a foot each half). */
const STRIDE = 0.48;
/** `count` steps from second `from`, going from one side and loudness to another. */
const steps = (from: number, count: number, pan: readonly [number, number], gain: readonly [number, number]) =>
  Array.from({ length: count }, (_, k) => {
    const share = k / (count - 1);
    const at = (ends: readonly [number, number]) => ends[0] + (ends[1] - ends[0]) * share;
    return [from + (k + 0.5) * STRIDE, 'step', at(pan), at(gain)] as const;
  });

/** The vessel's drives, near and to the side the picture has them on. */
const drives = (gain: number, pan: number): HeldSound[] =>
  gain > 0.01 ? [{ id: 'drives', voice: 'vessel.drive', gain, pan, rate: 1 }] : [];

export const boardingSound: FilmSound = {
  moments: [
    [ABOARD.boarding + 0.1, 'gate', -0.7, 1.6],
    ...steps(WALKS.recruit, 4, [-0.7, -0.45], [2.2, 2.6]),
    ...steps(WALKS.commander, 6, [0.35, 0], [1.8, 3.6]),
    [KNOWN, 'cloth', 0, 0.9],
  ],
  // Far off, then along its flank.
  held: (u) => {
    const near = 0.22 + 0.78 * ease((u - 9.2) / 3) * (1 - 0.35 * ease((u - 13) / 4));
    return drives(near * ease(u / 2) * (1 - ease((u - ABOARD.boarding + 0.5) / 0.6)), u < 9.6 ? 0.1 : 0.45);
  },
};

export const foundriesSound: FilmSound = {
  moments: [
    [MARKS.up, 'ring.wake', 0, 0.8],
    [MARKS.all, 'ring.wake', 0, 0.5],
  ],
  held: (u) => drives(0.7 * ease(u / 0.6) * (1 - ease((u - ABOARD.foundries + 0.4) / 0.5)), 0.2),
};

export const meetingSound: FilmSound = {
  moments: [
    [SALUTE.at, 'cloth', 0.35, 1],
    [SALUTE.at + SALUTE.after, 'cloth', -0.35, 1],
    [SALUTE.at + 0.3, 'step', 0.35, 2.4],
    [SALUTE.at + SALUTE.after + 0.32, 'step', -0.35, 2.4],
  ],
};
