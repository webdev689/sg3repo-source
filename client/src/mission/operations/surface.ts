// Material and water sampled at the actor, never the orbiting camera. Keep it analytical so a change
// of weather needs no global repaint, and a new arrival starts with the same wetness as everyone else.
import { cl, sm } from '../field/kit.ts';
import { terrainHabitat } from './biomes.ts';
import { stormWave, weatherAt } from './front.ts';
import type { XZ } from './land.ts';
import type { Region } from './regions.ts';
import { streams, stageOf, streamWidth } from './runoff.ts';
import { type Flood, inundation } from './tide.ts';

export type Surface = 'paving' | 'mud' | 'sand' | 'soil' | 'rock' | 'ash' | 'snow' | 'ice' | 'water';
export interface Contact {
  surface: Surface;
  inundation: number;
  slip: number;
}

export interface Conditions {
  time: number;
  missionSeed: number;
  weather: number;
}

/** Search at most four local tiles, including the apron on the far side of a tile seam.
 * Segments are short. The inner loop allocates nothing. Frost uses the same banks as its ice. */
export function channelContact(op: Region, x: number, z: number, front: number) {
  const wet = streams(op),
    level = stageOf(wet, front, 0);
  const n = op.radius / 64;
  const tile = (v: number) => Math.floor((v + op.radius) / 128);
  let hit = 0;
  for (let j = Math.max(0, tile(z - 10)); j <= Math.min(n - 1, tile(z + 10)); j++)
    for (let i = Math.max(0, tile(x - 10)); i <= Math.min(n - 1, tile(x + 10)); i++)
      for (const link of wet.byTile[i + n * j]!) {
        const dx = x - link.x,
          dz = z - link.z;
        if (link.pipe || Math.abs(dx) > 8 || Math.abs(dz) > 8) continue;
        const u = link.x1 - link.x,
          v = link.z1 - link.z;
        const t = cl((dx * u + dz * v) / (u * u + v * v)),
          dist = Math.hypot(dx - t * u, dz - t * v);
        const width = streamWidth(link.depth, level, link.outlet);
        hit = Math.max(hit, (1 - sm((dist / width - 0.65) / 0.38)) * (0.075 + 0.03 * level));
      }
  return hit;
}

export function surfaceAt(op: Region, at: XZ, feet: number, conditions: Conditions, pool?: Flood): Contact {
  const { x, z } = at,
    { time, weather, missionSeed } = conditions;
  const climate = op.province.climate;
  const wet = climate === 'rain' || climate === 'gale',
    cold = climate === 'snow';
  const front = weather >= 0 ? cl(weather) : weatherAt(stormWave(missionSeed, time), x, z);
  const deck = feet - op.height(x, z) > 0.33;
  const paved = deck || op.roadDistance(x, z) < 5;
  const channel = !paved && (wet || cold) ? channelContact(op, x, z, front) : 0;
  const onRoad =
    pool && !deck && Math.abs(pool.x - x) < 12 && Math.abs(pool.z - z) < 12 ? inundation(pool, x, z, feet) : 0;
  const depth = Math.max(onRoad, wet ? Math.max(channel, -feet) : 0);
  if (depth > 0.018) return { surface: 'water', inundation: depth, slip: cl(0.24 + 0.91 * depth) };
  // Snow left on the road freezes first. A sheltered depression contains more ice than a rock spur.
  if (cold) {
    const ice = channel > 0 || (paved ? front > 0.55 : op.land.grain(x, z) > 0.68);
    if (ice) return { surface: 'ice', inundation: 0, slip: 0.72 + 0.09 * front };
    return { surface: paved ? 'paving' : 'snow', inundation: 0, slip: paved ? 0.13 : 0.24 + 0.13 * front };
  }
  if (paved) return { surface: 'paving', inundation: 0, slip: wet ? 0.18 * front : 0.02 };
  const habitat = terrainHabitat(op, x, z);
  const former = wet && weather < 0 ? weatherAt(stormWave(missionSeed, time - 12), x, z) : front;
  const moisture =
    0.38 * front + 0.24 * former + 0.31 * habitat.wet + 0.17 * habitat.soil + (op.province.id === 'mire' ? 0.12 : 0);
  if (wet && moisture > 0.5 && habitat.soil > 0.32)
    return { surface: 'mud', inundation: 0, slip: 0.26 + 0.39 * sm((moisture - 0.5) * 2) };
  const hard = habitat.soil < 0.26;
  const surface = hard
    ? 'rock'
    : climate === 'dust'
      ? 'sand'
      : climate === 'ash'
        ? 'ash'
        : climate === 'shards'
          ? 'rock'
          : 'soil';
  return { surface, inundation: 0, slip: hard ? 0.04 : surface === 'sand' ? 0.19 : 0.08 };
}
