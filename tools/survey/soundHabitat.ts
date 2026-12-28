// Surface impact, contact lifetime and mass resonance. The field uses sound effects only.
import type { Province } from '../../client/src/mission/operations/provinces.ts';
import type { Surface } from '../../client/src/mission/operations/surface.ts';
export type Climate = Province['climate'];
export const foot: Record<Surface, readonly [number, number, number]> = {
  sand: [1260, 0.24, 112],
  mud: [498, 0.33, 85],
  water: [2630, 0.38, 142],
  rock: [1880, 0.15, 186],
  paving: [1060, 0.11, 221],
  soil: [790, 0.19, 124],
  snow: [3400, 0.29, 116],
  ice: [2800, 0.18, 242],
  ash: [1620, 0.28, 102],
};
const texture: Record<Climate, readonly [number, number, number]> = {
  rain: [310, 2050, 1900],
  gale: [205, 1430, 1300],
  dust: [370, 2720, 3400],
  ash: [184, 490, 2950],
  snow: [240, 860, 4500],
  shards: [450, 3640, 3800],
};
export function acousticProfile(climate: Climate, id: string, front: number, gust: number) {
  const [air, grain, cut] = texture[climate];
  const salt = Array.from(id).reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 7) >>> 0;
  const damp = climate === 'rain' || climate === 'gale',
    swell = 0.75 + 0.5 * gust;
  return {
    air: air * (0.58 + gust * 0.45 + front * 0.39),
    grain: grain * (0.88 + (0.24 * (salt % 97)) / 96),
    cut,
    wind: (0.079 + front * 0.176) * swell,
    floor: (0.036 + (0.02 * (salt % 29)) / 28) * (1 - front * 0.39) * swell,
    rain: front * (damp ? 0.042 : 0.009),
  };
}
