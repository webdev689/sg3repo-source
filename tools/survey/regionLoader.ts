// The map and controls stay active while a planet is built. Only the latest request may publish a region.
import type { Shape } from '../../client/src/mission/operations/geography.ts';
import { planHold } from '../../client/src/mission/operations/holdPlan.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { readRegion, type RegionCopy } from '../../client/src/mission/operations/regionCopy.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import type { Extent } from './messages.ts';

declare const TERRAIN: string;

export interface TerrainRequest {
  world: number;
  seed: number;
  shape: Shape;
  radius: Extent;
  held: boolean;
}

const recent = new Map<string, Region>();
let latest = 0;
let cancel: (() => void) | undefined;

/** An unavailable worker leaves readRegion to make its own survey on the page. Cancellation is checked before
 * calling it, even when a second selection arrives between delivery of the result and the next microtask. */
function survey(ask: TerrainRequest): Promise<RegionCopy | undefined> {
  if (typeof Worker === 'undefined' || typeof TERRAIN === 'undefined') return Promise.resolve(undefined);
  return new Promise((resolve) => {
    let url: string | undefined, worker: Worker | undefined;
    const finish = (copy?: RegionCopy) => {
      if (cancel !== stop) return;
      cancel = undefined;
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      resolve(copy);
    };
    const stop = () => finish();
    cancel = stop;
    try {
      url = URL.createObjectURL(new Blob([TERRAIN], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onmessage = ({ data }: MessageEvent<RegionCopy>) => finish(data);
      worker.onmessageerror = stop;
      worker.onerror = (event) => {
        event.preventDefault();
        stop();
      };
      worker.postMessage(ask);
    } catch {
      stop();
    }
  });
}

export async function loadRegion(
  world: number,
  seed: number,
  shape: Shape,
  radius: Extent,
  held: boolean,
): Promise<Region | undefined> {
  const id = ++latest;
  cancel?.();
  const key = [world, seed, shape, radius, held].join('/');
  const cached = recent.get(key);
  const copy = await (cached ? Promise.resolve(undefined) : survey({ world, seed, shape, radius, held }));
  if (id !== latest) return;
  const region = cached ?? readRegion(provinces[world]!, seed, shape, radius, held ? planHold : undefined, copy);
  if (cached) recent.delete(key);
  recent.set(key, region);
  if (recent.size > 2) recent.delete(recent.keys().next().value!);
  return region;
}
