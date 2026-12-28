// Residual strain in the ungraded rock and loose material shed after the last lift.
// This works on the survey grid consumed by both the mesh and the mission contacts.
import { sm } from '../field/kit.ts';
import { biomes } from './biomes.ts';
import type { Province } from './provinces.ts';
import { step } from './land.ts';

/** A pair of offset, finite fault traces along the dominant strike. The upthrown
 * block folds towards its break. The downthrown block leaves a low apron.
 * The ranges disappear into one another along strike, without a map-wide seam. */
export function strain(province: Province, seed: number, c: number, s: number) {
  const { throwMetres } = biomes[province.id]!;
  const offset = (seed % 691) - 345;
  const gap = 260 + (seed % 217);
  const hinge = (seed % 487) - 243;
  const scarp = (v: number) => sm((v + 9) / 25) * sm((200 - v) / 160) - 0.33 * sm((v + 193) / 135) * sm((30 - v) / 70);
  return (x: number, z: number, tilt: number, y: number, age: number) => {
    if (y < 10) return 0;
    const u = x * c + z * s - hinge;
    const v = z * c - x * s - offset + 41 * Math.sin(u * 0.005 + (seed % 23)) + 9 * (age - 0.5);
    const relief =
      scarp(v) * sm((895 - Math.abs(u - 190)) / 480) +
      0.69 * scarp(gap - v - 0.11 * u) * sm((841 - Math.abs(u + 336)) / 433);
    return throwMetres * relief * sm((y - 10) / 43) * (0.3 + 0.7 * sm(tilt * 4.5));
  };
}

/** Move excess material off steep faces. Spread it between the downslope
 * facets, with extra supply from the banks of incised tributaries. A channel's
 * own centre stays open. The shoreline and engineered shoulders are
 * never recipients. Deposits are accumulated separately to avoid scan bias. */
export function talus(
  province: Province,
  heights: Float32Array,
  n: number,
  lanes: Float32Array,
  protectedLand: Uint8Array,
  flow: Uint16Array,
) {
  const stable = biomes[province.id]!.repose;
  const changes = new Float32Array(heights.length);
  const deposit = new Int8Array(heights.length);
  const turns = [-1, -n - 1, -n, 1 - n, 1, n + 1, n, n - 1];
  const m = n + 32;
  const streams = [-1, -m - 1, -m, 1 - m, 1, m + 1, m, m - 1];
  const usable = (k: number) => !protectedLand[k] && lanes[k]! > 19 && heights[k]! > 1.8;
  for (let j = 3; j < n - 3; j++)
    for (let i = 3; i < n - 3; i++) {
      const k = j * n + i;
      if (!usable(k)) continue;
      const y = heights[k]!;
      const head = (j + 16) * m + i + 16;
      const stream = flow[head]! >>> 8;
      const steep = y - Math.min(heights[k - 1]!, heights[k + 1]!, heights[k - n]!, heights[k + n]!);
      if (steep < stable * step * 0.65 && stream < 17) continue;
      let bearing = -1,
        excess = 0;
      for (let a = 0; a < 8; a++) {
        const next = k + turns[a]!;
        const drop = (y - heights[next]!) * (a % 2 ? Math.SQRT1_2 : 1);
        if (drop > excess && usable(next)) {
          bearing = a;
          excess = drop;
        }
      }
      if (bearing < 0) continue;
      const volume = Math.min(
        1.14,
        0.22 * Math.max(0, excess - stable * step) + 0.31 * sm((stream - 16) / 39) * sm(excess / 1.8),
      );
      if (volume < 0.01) continue;
      for (let side = -1; side <= 1; side++) {
        const a = (bearing + side + 8) & 7;
        const next = k + turns[a]!;
        if (!usable(next)) continue;
        const supply = volume * (side ? 0.24 : 0.52);
        const streamBed = flow[head + streams[a]!]! >>> 8;
        if (streamBed > 25) continue;
        const moved = Math.min(supply, Math.max(0, (y - heights[next]!) * 0.15));
        changes[next]! += moved;
        changes[k]! -= moved;
      }
    }
  for (let k = 0; k < heights.length; k++)
    if (changes[k]) {
      heights[k] = Math.min(327.55, Math.max(0.28, heights[k]! + changes[k]!));
      deposit[k] = Math.max(-127, Math.min(127, Math.round(changes[k]! * 100)));
    }
  return deposit;
}
