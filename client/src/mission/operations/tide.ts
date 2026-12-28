// A culvert backs up where a minor basin drains into a shallow road cutting. The same gauge
// drives the diversion, the level of water over the road and the survey contact flags.
import { cl, sm } from '../field/kit.ts';
import type { FieldG, Point, Soil } from '../render/g.ts';
import { stormWave, weatherAt } from './front.ts';
import { distance, type XZ } from './land.ts';
import { nearPass } from './pass.ts';
import type { Region } from './regions.ts';
import { streams } from './runoff.ts';

interface Sill extends XZ {
  road: number;
  bed: number;
  ux: number;
  uz: number;
}
export interface Flood extends Sill {
  rise: number;
  closed: boolean;
}

const basins = new WeakMap<Region['roads'], { stream: ReturnType<typeof streams>; sill: Sill | null }>();

/** Only existing drains beside a major road qualify. Never overtop a bridge, pad or bore.
 * Ignore an outlet too far below the road to back up over it. */
export function basin(op: Region): Sill | null {
  const wet = op.province.climate === 'rain' || op.province.climate === 'gale';
  if (!wet || op.shape === 'Lava branches') return null;
  const stream = streams(op),
    old = basins.get(op.roads);
  if (old?.stream === stream) return old.sill;
  let best: Sill | null = null,
    score = -Infinity;
  const drains = stream.byTile.flatMap((tile) => tile.filter((s) => s.pipe));
  for (const pipe of drains) {
    const y = op.height(pipe.x, pipe.z);
    for (let road = 0; road < op.roads.length; road++) {
      const { line, minor, street } = op.roads[road]!;
      if (minor || street) continue;
      for (let i = 7; i < line.length - 7; i++) {
        const p = line[i]!;
        if (Math.abs(p.x - pipe.x) > 15 || Math.abs(p.z - pipe.z) > 15 || p.bridge) continue;
        const d = distance(pipe, p);
        if (d > 15 || y < p.y - 0.95 || y > p.y + 4) continue;
        const before = line[i - 3]!,
          after = line[i + 3]!,
          length = distance(before, after);
        if (length < 8 || Math.abs(after.y - before.y) > length * 0.069) continue;
        const dip = (before.y + after.y) * 0.5 - p.y;
        const value = Math.min(150, pipe.depth) * 0.025 + dip * 6 - d * 0.2 - Math.abs(y - p.y);
        if (
          value <= score ||
          nearPass(op, p, 15) ||
          op.nodes.some((q) => distance(p, q) < 28) ||
          line.slice(i - 4, i + 5).some((q) => q.bridge || (q.roof ?? 0) > 0)
        )
          continue;
        score = value;
        best = {
          x: p.x,
          z: p.z,
          road,
          bed: p.y,
          ux: (after.x - before.x) / length,
          uz: (after.z - before.z) / length,
        };
      }
    }
  }
  basins.set(op.roads, { stream, sill: best });
  return best;
}

/** The moving storm fills the basin over several seconds. Sampling upstream history by clock
 * avoids dependence on which player arrived first, or which frames a slow machine skipped. */
export function floodAt(op: Region, seed: number, time: number, setting: number): Flood | undefined {
  const sill = basin(op);
  if (!sill) return;
  const sample = (lag: number) => weatherAt(stormWave(seed, time - lag), sill.x, sill.z);
  const rain = setting >= 0 ? cl(setting) : sample(0) * 0.35 + sample(5) * 0.4 + sample(14) * 0.25;
  const rise = 0.74 * sm((rain - 0.6) / 0.36);
  if (rise <= 0.012) return;
  return { ...sill, rise, closed: rise > 0.5 };
}

export function washout(op: Region, seed: number, time: number, setting: number, closed: number): number {
  // Actual contact hazards take precedence. The caller keeps its manual closure for when the water falls.
  const pool = floodAt(op, seed, time, setting);
  return pool?.closed ? pool.road : closed;
}

/** Return the water above the road crown. On the shoulders it runs off into the ditch.
 * Station height is asphalt height less the six-centimetre wearing surface. */
export function inundation(pool: Flood, x: number, z: number, ground: number): number {
  const dx = x - pool.x,
    dz = z - pool.z;
  const along = (dx * pool.ux + dz * pool.uz) / 7;
  const across = (dx * pool.uz - dz * pool.ux) / 11;
  const factor = 1 - sm((along * along + across * across - 0.36) / 0.64);
  return Math.max(0, Math.min(pool.rise, pool.bed + pool.rise - ground)) * factor;
}

export function impassable(pool: Flood, x: number, z: number, ground: number) {
  // The lip is already streaming fast enough to sweep a wheel sideways. Keep a margin
  // at the edge of the deep area, without closing the whole hillside.
  return pool.closed && Math.abs(pool.x - x) < 12 && Math.abs(pool.z - z) < 12 && inundation(pool, x, z, ground) > 0.34;
}

const deep: Soil = { light: [0.19, 0.18, 0.15], sun: 1, slope: -0.52 };
const edge: Soil = { light: [0.24, 0.22, 0.18], sun: 1, slope: -0.84 };
export function drawWashout(g: FieldG, op: Region, t: number, setting: number) {
  const pool = floodAt(op, op.missionSeed ?? op.seed, t, setting);
  if (!pool || distance(pool, g.cam) > 210) return;
  const at = (along: number, across: number): Point => {
    const x = pool.x + pool.ux * along - pool.uz * across,
      z = pool.z + pool.uz * along + pool.ux * across,
      bed = op.height(x, z),
      depth = inundation(pool, x, z, bed);
    return [x, bed + depth + 0.069 - 0.14 * (1 - sm(depth / 0.035)), z];
  };
  const shade = (p: Point) => (p[1] > pool.bed + 0.18 ? deep : edge);
  const step = g.cam.economy ? 2 : 1;
  for (let i = -7; i < 7; i += step) {
    let a = at(i, -11),
      b = at(i + step, -11);
    for (let j = -11 + step; j <= 11; j += step) {
      const c = at(i + step, j),
        d = at(i, j);
      g.ground(a, c, b, shade(a), shade(c), shade(b));
      g.ground(a, d, c, shade(a), shade(d), shade(c));
      a = d;
      b = c;
    }
  }
}
