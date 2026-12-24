// How high the floor is under what the scene draws: the wreck's decks and ramps, the yard round its transmat ring, or a
// mission's own ground. The rules keep the same levels (`Run::floor` and `Run::grade`).
import { stageOf } from '../../platform/introStage.ts';
import { deckLevel, type Ramps } from '../wreck/incline.ts';
import { roadY } from '../vehicles/road.ts';
import { height } from '../field/ground.ts';
import { depthOf } from './fragments.ts';
import { field, road, run } from './frame.ts';
import { clamp, hypot } from './shared.ts';

/** The ground's own height: a mission's at a point, a road's along it, and nought in the wreck and the yard. */
export const grade = (x: number, z: number) => field?.height(x, z) ?? (road ? roadY(road, z) : 0);

/** The wreck's deck or a mission's ground, before any crater. */
export const standing = (ramps: Ramps | undefined, x: number, z: number) => grade(x, z) + deckLevel(ramps ?? [], x, z);

export const craterDepth = (x: number, z: number) => depthOf(run.craters, x, z);

/** What the open ground adds to a height over it: its own, less any crater. */
export const relief = (x: number, z: number) => grade(x, z) - craterDepth(x, z);

/** How far the ground is drawn over its own level at `x`, `z`: up on the yard's transmat pad, or down in a crater. The
 *  pad runs out past its lip, so that a mark laid across it never dips under its steps. */
export const groundAt = (x: number, z: number) =>
  (field ? 0 : 0.12 * clamp(2 * (2.75 - hypot(x, z + 101)))) || relief(x, z);

/** `groundAt`, where the open ground is uneven within `radius` of a mark laid on it. */
export const rising = (x: number, z: number, radius: number) =>
  field ||
  hypot(x, z + 101) < 2.75 + radius ||
  run.craters.some((pit) => hypot(x - pit.x, z - pit.z) < pit.radius + radius)
    ? groundAt
    : undefined;

/** How high a soldier's picture lies: over any blood, and over all the ground it covers. A crater only digs down, so
 *  the highest is the soil it left alone, and near the pad the pad. */
export const lying = (x: number, z: number) => grade(x, z) + (!field && hypot(x, z + 101) < 4 ? 0.12 : 0) + 0.046;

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
