// How high the floor is under what the scene draws: the wreck's decks and ramps, the yard round its transmat ring, or a
// mission's own ground. The rules keep the same levels (`Run::floor` and `Run::grade`).
import { stageOf } from '../../platform/introStage.ts';
import { deckLevel, type Ramps } from '../wreck/incline.ts';
import { height } from '../field/ground.ts';
import { depthOf } from './fragments.ts';
import { field, run } from './frame.ts';
import { hypot } from './shared.ts';

/** The ground's own height: a mission's at a point, and nought in the wreck and the yard. */
export const grade = (x: number, z: number) => field?.height(x, z) ?? 0;

/** The wreck's deck or a mission's ground, before any crater. */
export const standing = (ramps: Ramps | undefined, x: number, z: number) => grade(x, z) + deckLevel(ramps ?? [], x, z);

export const craterDepth = (x: number, z: number) => depthOf(run.craters, x, z);

/** What the open ground adds to a height over it: its own, less any crater. */
export const relief = (x: number, z: number) => grade(x, z) - craterDepth(x, z);

/** Whether a height on the ground at `z` is in the open: the yard starts where the wreck's bow ends. */
export const inOpen = (z: number) => !!field || z < -85;

/** Whether a point is on the yard's transmat ring, which stands over the ground round it. */
export const onRing = (x: number, z: number) => !field && hypot(x, z + 101) < 1.83;

/** Where a thing set down in the open rests. */
export function soil(x: number, z: number) {
  if (stageOf(run.step).relay) return 0;
  if (onRing(x, z)) return 0.122;
  return field ? relief(x, z) : height(x, z) - craterDepth(x, z);
}
