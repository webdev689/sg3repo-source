import { courtHeight } from './courtAnnex.ts';
import { LOOKOUT_REACH } from './courtLookout.ts';
import { shipName, shuttleName, type City } from './raumData.ts';

type Segments = City['blocks'];
type Grid = Map<number, Segments>;
const indexes = new WeakMap<Segments, Grid>();
// Eye at 1.65 m, plate anchor at 1.85 m. Slice the opaque city between them.
// Keep a margin around the playable decks for edge geometry.
const depthLimit = LOOKOUT_REACH + 2;
const height = 1.75;
const size = 3;
const cell = (value: number) => Math.floor(value / size);
const key = (x: number, z: number) => x + 64 * z;
const limit = (value: number, extent: number) => Math.max(-extent, Math.min(extent, value));

/** Cut the static triangles in their original upload order, without copying the city mesh.
 * A high floor above us and a curb underfoot block neither the player nor their name. */
export function courtSight(city: City, chunks: readonly Float32Array[]): Segments {
  const lines: Segments = [];
  const grid: Grid = new Map();
  indexes.set(lines, grid);
  function add(startX: number, startZ: number, endX: number, endZ: number) {
    const edgeX = endX - startX,
      edgeZ = endZ - startZ;
    const left = Math.min(startX, endX),
      right = Math.max(startX, endX),
      near = Math.min(startZ, endZ),
      far = Math.max(startZ, endZ);
    if (right < -28 || left > 28 || far < -depthLimit || near > depthLimit) return;
    const width = Math.hypot(edgeX, edgeZ);
    if (!(width > 0.00001)) return;
    const line = {
      x: (startX + endX) / 2,
      z: (startZ + endZ) / 2,
      c: edgeX / width,
      s: -edgeZ / width,
      w: width,
      d: 0,
    };
    lines.push(line);
    const lastX = cell(Math.min(28, right)),
      lastZ = cell(Math.min(depthLimit, far));
    for (let x = cell(Math.max(-28, left)); x <= lastX; x++)
      for (let z = cell(Math.max(-depthLimit, near)); z <= lastZ; z++) {
        const id = key(x, z);
        const bucket = grid.get(id);
        if (bucket) bucket.push(line);
        else grid.set(id, [line]);
      }
  }
  let base = 0;
  for (const chunk of chunks) {
    const end = base + chunk.length / 12;
    for (const part of city.parts) {
      if (
        part.track.length ||
        part.id === shipName ||
        part.id === shuttleName ||
        part.first >= end ||
        part.first + part.count <= base
      )
        continue;
      const annex = part.id === 'Watch Mess and east gallery';
      if (part.min[1] > height || part.max[1] < height) continue;
      const yAt = (k: number) => chunk[k + 1]! - (annex ? courtHeight(chunk[k]!, chunk[k + 2]!) : 0);
      const stop = (Math.min(end, part.first + part.count) - base) * 12;
      for (let i = Math.max(0, part.first - base) * 12; i < stop; i += 36) {
        // Material slots 12 and up contain masked signs, cutouts or other nonstructural art.
        if (chunk[i + 11]! >= 12) continue;
        const first = yAt(i) < height,
          second = yAt(i + 12) < height,
          third = yAt(i + 24) < height;
        if (first === second && first === third) continue;
        // The isolated vertex owns both edges crossing the slice.
        const a = first === second ? i + 24 : first === third ? i + 12 : i;
        const b = a === i ? i + 12 : i;
        const other = a === i + 24 ? i + 12 : i + 24;
        const x = chunk[a]!,
          y = yAt(a),
          z = chunk[a + 2]!;
        const along = (height - y) / (yAt(b) - y);
        const across = (height - y) / (yAt(other) - y);
        add(
          x + (chunk[b]! - x) * along,
          z + (chunk[b + 2]! - z) * along,
          x + (chunk[other]! - x) * across,
          z + (chunk[other + 2]! - z) * across,
        );
      }
    }
    base = end;
  }
  return lines;
}

/** Scan only the grid cells along the ray. Ordinary movement rectangles have no index and
 * fall back to the caller's rotated-box test. No allocations on the per-frame path. */
export function courtObstructed(
  lines: Segments,
  eyeX: number,
  eyeZ: number,
  x: number,
  z: number,
): boolean | undefined {
  const grid = indexes.get(lines);
  if (!grid) return undefined;
  const deltaX = x - eyeX,
    deltaZ = z - eyeZ;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(deltaX), Math.abs(deltaZ)) / size));
  if (!Number.isFinite(steps) || steps > 100) return false;
  let startX = cell(limit(eyeX, 28)),
    startZ = cell(limit(eyeZ, depthLimit));
  for (let step = 1; step <= steps; step++) {
    const endX = cell(limit(eyeX + (deltaX * step) / steps, 28)),
      endZ = cell(limit(eyeZ + (deltaZ * step) / steps, depthLimit));
    for (let col = Math.min(startX, endX); col <= Math.max(startX, endX); col++)
      for (let row = Math.min(startZ, endZ); row <= Math.max(startZ, endZ); row++) {
        const bucket = grid.get(key(col, row));
        if (!bucket) continue;
        for (const wall of bucket) {
          const offsetX = eyeX - wall.x,
            offsetZ = eyeZ - wall.z;
          const side = offsetX * wall.s + offsetZ * wall.c;
          const reach = deltaX * wall.s + deltaZ * wall.c;
          if (side * (side + reach) > 0) continue;
          if (Math.abs(offsetX * deltaZ - offsetZ * deltaX) > wall.w * 0.5 * Math.abs(reach)) continue;
          if (
            reach !== 0 ||
            Math.abs((offsetX + deltaX * 0.5) * wall.c - (offsetZ + deltaZ * 0.5) * wall.s) <=
              0.5 * (wall.w + Math.abs(deltaX * wall.c - deltaZ * wall.s))
          )
            return true;
        }
      }
    startX = endX;
    startZ = endZ;
  }
  return false;
}
