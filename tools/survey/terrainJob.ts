// This worker generates one planet and gives up its arrays. The renderer has its own worker and never waits
// for a planet that the player has skipped.
import { planHold } from '../../client/src/mission/operations/holdPlan.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { packRegion } from '../../client/src/mission/operations/regionCopy.ts';
import { generateRegion } from '../../client/src/mission/operations/regions.ts';
import type { TerrainRequest } from './regionLoader.ts';

onmessage = ({ data }: MessageEvent<TerrainRequest>) => {
  const { world, seed, shape, radius, held } = data;
  const copy = packRegion(generateRegion(provinces[world]!, seed, shape, radius, held ? planHold : undefined));
  const { bed, soil, flow, catchment } = copy.runoff;
  const { heights, lanes, reserved, detail } = copy.survey;
  const transfer = new Set<ArrayBuffer>();
  for (const grid of [bed, soil, flow, catchment, heights, lanes, reserved, detail.lift, detail.grain, detail.deposit])
    if (grid?.buffer instanceof ArrayBuffer) transfer.add(grid.buffer);
  postMessage(copy, [...transfer]);
};
