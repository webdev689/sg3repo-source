import type { Camera } from '../../client/src/mission/render/g.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
export function fromAbove(by: Camera, region: Region, view: string): Camera {
  const edge = region.radius - 2,
    held = (value: number) => Math.max(-edge, Math.min(edge, value)),
    [x, z] = [held(by.x), held(by.z)];
  return {
    ...by,
    x,
    z,
    y: Math.max(Math.max(0, region.height(x, z)) + (view === 'growth' ? 0.62 : 1.75), Math.min(710, by.y)),
  };
}
