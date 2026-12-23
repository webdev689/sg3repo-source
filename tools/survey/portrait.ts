// The land of a mission's region, and the small moving picture of it that hangs on the planet's screen.
import { missionTypes } from '../../client/src/mission/operations/deployments.ts';
import { defaults, type Shape } from '../../client/src/mission/operations/geography.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import type { Pick } from './deployment.ts';
import type { Draw } from './messages.ts';

/** The view each landform opens on. */
const openings: Partial<Record<Shape, string>> = {
  'Fallen city': 'city',
  'Timberline': 'wide',
  'Archipelago': 'platform',
  'Sea cliffs': 'platform',
};
export const opening = (shape: Shape) => openings[shape] ?? 'ridge';
/** A place to hold is planned where a city would be. */
export const shapeOf = ({ world, held }: Pick): Shape => (held ? 'Fallen city' : defaults[provinces[world]!.id]);

export function portrait(pick: Pick, time: number, steady: boolean): Draw {
  const shape = shapeOf(pick);
  return {
    ...{ type: 'draw', width: 640, height: 360, ...pick, shape, extent: 1024, mode: missionTypes[0] },
    ...{ missionSeed: 1, closed: -1, view: opening(shape), epoch: -1 },
    ...{ along: steady ? 0.41 : 0.5 - 0.45 * Math.cos(time * 0.1), time, fieldTime: time, weather: 0.04 },
    ...{ still: steady, steady, walk: false },
  };
}
