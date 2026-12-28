// The open sky belongs to the whole region. The room needs its heights even where a squad has no reason to go.
import { backdropAxis } from './outerLand.ts';
import { standsWhole, type FieldPart } from './fieldDamage.ts';
import { gridOf, step } from './land.ts';
import type { Region } from './regions.ts';
import type { Stand, Standing } from './structures.ts';

/** As in land/flight.rs. Leave room past either end of a pass for the bank and its full wingspan. */
const cell = 16,
  margin = 512;

type Bounds = readonly [west: number, north: number, east: number, south: number];

/** One upper bound per cell in whole metres. Most of the mission itself is zero here: the rules have its finer
 *  relief already and know which of its buildings still stand. */
export function flightGround(
  region: Region,
  [west, north, east, south]: Bounds,
  parts: readonly FieldPart[],
  { fixed, open }: { fixed: readonly FieldPart[]; open: readonly Standing[] },
) {
  const left = Math.floor(west / cell) * cell - margin,
    top = Math.floor(north / cell) * cell - margin,
    width = Math.ceil((east + margin - left) / cell),
    depth = Math.ceil((south + margin - top) / cell),
    peaks = new Uint16Array(width * depth);
  const raise = (x: number, z: number, radius: number, high: number) => {
    const i0 = Math.max(0, Math.floor((x - radius - left) / cell)),
      j0 = Math.max(0, Math.floor((z - radius - top) / cell)),
      i1 = Math.min(width - 1, Math.floor((x + radius - left) / cell)),
      j1 = Math.min(depth - 1, Math.floor((z + radius - top) / cell)),
      y = Math.ceil(high);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * width + i;
        if (y > peaks[k]!) peaks[k] = y;
      }
  };

  // A 16 m square contains four by four drawn quads. Include all 25 corners so even a one-vertex peak counts.
  const { count, extent } = gridOf(region);
  for (let j = 0; j < depth; j++)
    for (let i = 0; i < width; i++) {
      const x = left + i * cell,
        z = top + j * cell;
      if (x < -extent || z < -extent || x >= extent || z >= extent) continue;
      const base = (x + extent) / step + ((z + extent) / step) * count;
      let high = 0;
      for (let v = 0; v <= cell / step; v++)
        for (let u = 0; u <= cell / step; u++) high = Math.max(high, region.heights[base + v * count + u]!);
      if (high > 327.67 || x < west || z < north || x + cell > east || z + cell > south)
        peaks[j * width + i] = Math.ceil(high);
    }

  // Past the survey edge, include each vertex over the full reach of the triangles meeting it. The seam shares
  // the region's finer corners, and the outermost mountains are drawn on a coarser grid.
  const axis = backdropAxis(extent);
  const span = (i: number) => Math.max(axis[i + 1]! - axis[i]!, axis[i]! - axis[i - 1]!);
  for (let j = 1; j < axis.length - 1; j++) {
    const z = axis[j]!;
    if (z < top - 32 || z > top + depth * cell + 32) continue;
    for (let i = 1; i < axis.length - 1; i++) {
      const x = axis[i]!;
      if (x < left - 32 || x > left + width * cell + 32) continue;
      const out = Math.max(Math.abs(x), Math.abs(z)) - extent;
      if (out > 0) raise(x, z, Math.max(span(i), span(j)), region.raw(x, z));
      if (out === 0)
        for (let u = 0; u < cell; u += step) {
          if (Math.abs(x) === extent && z < extent) raise(x, z + u, cell, region.height(x, z + u));
          if (Math.abs(z) === extent && x < extent) raise(x + u, z, cell, region.height(x + u, z));
        }
    }
  }

  const live = new Set(parts.map(({ id }) => id));
  const solid = ({ x, y, z, w, h, d }: Stand) => raise(x, z, Math.hypot(w, d) / 2, y + h / 2);
  for (const part of fixed) if (!live.has(part.id) && standsWhole(part)) solid(part);
  for (const place of open) {
    const { x, z } = place.at;
    if (
      x + place.far < left ||
      z + place.far < top ||
      x - place.far > left + width * cell ||
      z - place.far > top + depth * cell
    )
      continue;
    for (const stand of place.stands) solid(stand);
    for (const cap of place.tops) raise(cap.x, cap.z, cap.span, cap.high);
  }
  return peaks;
}
