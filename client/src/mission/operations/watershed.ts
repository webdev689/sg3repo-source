// Run once on the region's grid, before siting roads or laying the ground mesh.
import { cl, mix, sm } from '../field/kit.ts';
import { sample, step } from './land.ts';
import type { Terrain } from './provinces.ts';

// Seasonal runoff can wear rock long after most of the surface has dried out.
const climate: Record<Terrain, { wear: number; moisture: number }> = {
  spore: { wear: 0.77, moisture: 1 },
  frost: { wear: 0.64, moisture: 0.69 },
  ocean: { wear: 0.55, moisture: 0.94 },
  desert: { wear: 0.43, moisture: 0.42 },
  storm: { wear: 0.82, moisture: 0.84 },
  crystal: { wear: 0.38, moisture: 0.62 },
  cinder: { wear: 0.31, moisture: 0.35 },
};

/** Flood from the open edge and sea in rising order. A hollow first reached at a
 *  saddle drains at the saddle's height. Keep that level separate from the actual
 *  surface so plateaux do not replace valleys or the insides of old craters. */
function outlets(bed: Float32Array, count: number, offsets: number[]) {
  const level = new Uint16Array(bed.length).fill(65535),
    spill = new Int32Array(bed.length).fill(-1),
    order = new Uint32Array(bed.length);
  // A queue per centimetre of the mission's height range. First in, first out
  // keeps the route from a pool to its spillway short even in a broad depression.
  const first = new Int32Array(32768).fill(-1),
    last = new Int32Array(32768),
    next = new Int32Array(bed.length).fill(-1);
  function enter(k: number, height: number) {
    level[k] = height;
    if (first[height] === -1) first[height] = k;
    else next[last[height]!] = k;
    last[height] = k;
  }
  const cm = (k: number) => Math.min(32767, Math.max(0, Math.round(100 * bed[k]!)));
  for (let k = 0; k < bed.length; k++)
    if (bed[k]! <= 0 || k < count || k >= bed.length - count || k % count === 0 || k % count === count - 1)
      enter(k, cm(k));
  let size = 0;
  for (let h = 0; h < first.length; h++)
    for (let k = first[h]!; k !== -1; k = next[k]!) {
      // The entire perimeter is already queued. Any unvisited neighbour is interior.
      if (bed[k]! > 0 && k >= count && k < bed.length - count && k % count && k % count !== count - 1)
        order[size++] = k;
      for (const offset of offsets) {
        const i = k + offset;
        if (level[i] !== 65535) continue;
        const y = cm(i);
        if (y <= h) spill[i] = k;
        enter(i, Math.max(h, y));
      }
    }
  return { level, spill, order: order.subarray(0, size) };
}

/** Each cell drains across the steepest of eight triangular facets. Project
 *  that descent onto both ends of the face. Water on a planar slope keeps
 *  its bearing between the compass points instead of making parallel grooves. */
function incise(bed: Float32Array, count: number, strength: number, rain: number, moisture: number) {
  const offsets = [-1, -count - 1, -count, 1 - count, 1, count + 1, count, count - 1];
  const { level, spill, order } = outlets(bed, count, offsets);
  const area = new Float32Array(bed.length).fill(rain),
    cut = bed.slice(),
    main = new Int16Array(bed.length),
    side = new Int16Array(bed.length),
    share = new Float32Array(bed.length);
  // For each facet measure the fall along its cardinal edge and then across
  // to the diagonal. Outside the wedge of the triangle, take the nearer edge.
  for (let i = order.length - 1; i >= 0; i--) {
    const k = order[i]!,
      h = level[k]!;
    let best = 0,
      a = 0,
      b = 0,
      t = 0;
    for (let d = 0; d < 8; d++) {
      const axis = offsets[(d + 1) & 6]!,
        diagonal = offsets[d | 1]!;
      const along = h - level[k + axis]!,
        total = h - level[k + diagonal]!;
      if (total <= 0 && along <= 0) continue;
      const across = total - along;
      const grade =
        across <= 0 ? along * along : across >= along ? 0.5 * total * total : along * along + across * across;
      if (grade <= best) continue;
      best = grade;
      t = across <= 0 ? 0 : across >= along ? 1 : across / along;
      a = t === 1 ? diagonal : axis;
      b = t === 0 ? axis : diagonal;
    }
    if (best) {
      main[k] = a;
      side[k] = b;
      share[k] = t;
      const second = area[k]! * t;
      area[k + a]! += area[k]! - second;
      area[k + b]! += second;
    } else if (spill[k]! >= 0 && h * 0.01 > bed[k]! + 0.005) {
      // Small pools spill in a storm. Deep craters retain their water.
      const depth = h * 0.01 - bed[k]!;
      const out = spill[k]!,
        pass = 1 - sm(depth / (2.4 * rain));
      if (pass > 0) {
        area[out]! += area[k]! * pass;
        main[k] = side[k] = out - k;
      }
    }
  }
  // Solve from the outlets uphill. A larger stream cuts closer to its
  // downstream bed, slowing when it reaches the surface of a pool.
  const surface = (j: number) => (!main[j] && level[j]! * 0.01 > bed[j]! + 0.005 ? level[j]! * 0.01 : cut[j]!);
  for (const k of order) {
    if (!main[k]) continue;
    const y = bed[k]!,
      downstream = mix(surface(k + main[k]), surface(k + side[k]!), share[k]!),
      floor = Math.min(y, Math.max(0, downstream)),
      stream = strength * Math.sqrt(area[k]!);
    cut[k] = floor + (y - floor) / (1 + stream);
  }
  // Carry eroded sediment downhill. As a steep gully opens onto gentler
  // ground the flow loses carrying capacity and drops part of its load.
  // Keep the dominant outflow and catchment size for the river banks and their deltas.
  // Four bits for direction, four for deposited sediment, eight for the square root of catchment area.
  const silt = new Float32Array(bed.length),
    drainage = new Uint16Array(bed.length);
  for (let i = order.length - 1; i >= 0; i--) {
    const k = order[i]!,
      a = k + main[k]!,
      b = k + side[k]!,
      t = share[k]!;
    const drop = cut[k]! - mix(cut[a]!, cut[b]!, t);
    const tilt = Math.max(0, drop / (step * Math.sqrt(1 + t * t)));
    const flow = Math.sqrt(area[k]!),
      load = silt[k]! + (bed[k]! - cut[k]!) * 0.42,
      capacity = 0.84 * tilt * flow,
      deposit = Math.min(1.6, Math.max(0, load - capacity) * 0.39) * (1 - sm(tilt * 1.8));
    cut[k] = Math.min(327.5, cut[k]! + deposit);
    if (main[k]) {
      if (bed[a]! > 0) silt[a]! += (load - deposit) * (1 - t);
      if (bed[b]! > 0) silt[b]! += (load - deposit) * t;
    }
    if (flow >= 3) {
      const direction = offsets.indexOf(t > 0.5 ? side[k]! : main[k]!);
      drainage[k] =
        (direction + 1) | (Math.min(15, Math.round(deposit * 10)) << 4) | (Math.min(255, Math.round(flow * 2)) << 8);
    }
    // Upstream samples have already sent their load. Reuse their buffer
    // for the amount of water and fine soil a plant's roots can reach.
    silt[k] = moisture * (0.25 * rain + (0.82 * flow) / (flow + 5) + 0.17 * deposit) * (1 - 0.8 * sm(tilt));
  }
  const habitat = new Float32Array(bed.length);
  // One byte stores the square root of the upstream area in half-cell units.
  // The paint transfer is effectively saturated by this point. Retire the full flow grid.
  const catchment = new Uint8Array(bed.length);
  const bank = (a: Float32Array, k: number) => {
    const sides = a[k - 1]! + a[k + 1]! + a[k - count]! + a[k + count]!;
    const corners = a[k - count - 1]! + a[k - count + 1]! + a[k + count - 1]! + a[k + count + 1]!;
    return (4 * a[k]! + 2 * sides + corners) / 16;
  };
  // Spread the cut over both banks and keep shorelines on their original side
  // of sea level. The damp strip outlasts the water that carved the gully.
  for (const k of order) {
    const y = bed[k]!;
    bed[k] = mix(y, Math.max(Math.min(y, 0.01), bank(cut, k)), sm(y / 6));
    habitat[k] = cl(bank(silt, k)) * sm(y / 2);
    catchment[k] = Math.min(255, Math.round(2 * Math.sqrt(area[k]! / rain)));
  }
  return { soil: habitat, flow: drainage, catchment };
}

export interface SharedLand {
  key: string;
  bed: Float32Array;
  soil: Float32Array;
  flow: Uint16Array;
  catchment: Uint8Array;
}

function carve(
  rock: (x: number, z: number) => number,
  extent: number,
  count: number,
  terrain: Terrain,
  history: { erosion: number; rain: number },
  key: string,
): SharedLand {
  const bed = new Float32Array(count * count);
  for (let j = 0; j < count; j++)
    for (let i = 0; i < count; i++) bed[j * count + i] = rock(i * step - extent, j * step - extent);
  const { wear, moisture } = climate[terrain];
  return { key, bed, ...incise(bed, count, wear * history.erosion, history.rain, moisture) };
}

/** Give rivers an extra 64 m outside the region. Ease the last few samples into the
 *  distant hills, so a stream never starts or stops at the playable grid's edge. */
export function watershed(
  rock: (x: number, z: number) => number,
  radius: number,
  terrain: Terrain,
  history = { erosion: 1, rain: 1 },
  key = '',
  saved?: SharedLand,
) {
  const extent = radius + 64,
    count = (2 * extent) / step + 1;
  const size = count * count;
  const data =
    key &&
    saved?.key === key &&
    saved.bed.length === size &&
    saved.soil.length === size &&
    saved.flow.length === size &&
    saved.catchment?.length === size
      ? saved
      : carve(rock, extent, count, terrain, history, key);
  const { bed, soil, catchment } = data;
  function height(x: number, z: number) {
    const margin = extent - Math.max(Math.abs(x), Math.abs(z));
    if (margin <= 0) return rock(x, z);
    const y = sample(bed, x, z, count);
    return margin >= 48 ? y : mix(rock(x, z), y, sm(margin / 48));
  }
  height.data = data;
  height.habitat = (x: number, z: number) => (sample(bed, x, z, count) <= 0 ? 0 : sample(soil, x, z, count));
  height.survey = { bed, soil, count, catchment };
  return height;
}

export type Survey = ReturnType<typeof watershed>['survey'];

/** Aligned 4 m samples. The watershed grid extends past the graded grid on every side.
 *  Add this offset to a graded index to get the original soil, bed or discharge in that row. */
export function surveyOffset(survey: Survey, count: number, row: number) {
  const margin = (survey.count - count) / 2;
  return margin * (survey.count + 1) + 2 * margin * row;
}
