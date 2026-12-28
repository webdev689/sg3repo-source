// Group corners within a small box in each moving part's own coordinates, before posing.
// Never weld across a joint, replace a paint sample, or alter the rig in use at close range.
import type { VehicleState } from '../../rules/vehicles.ts';
import type { G, Model } from '../render/g.ts';

/** The army's vehicles now drawn plain. Each stays so until it is well past the line, so that none flickers on it. */
const plain = new Set<number>();

/** Keep nearby vehicles and anything enlarged through a sight at full detail. */
export function distantHull(distance: number, pixelsPerMetre: number, tier: 0 | 1 | 2, was = false) {
  const slack = was ? 1.12 : 1;
  return distance * slack > 18 && pixelsPerMetre < (tier === 0 ? 17 : tier === 1 ? 13 : 9) * slack;
}

/** Only army vehicles have a reduced rig. A detached camera can still see its driver's own vehicle. */
export function distantArmour(g: Pick<G, 'cam' | 'project'>, car: VehicleState, ride: number | undefined) {
  if (car.frame === 'mastiff' || car.id === ride) return false;
  const distance = Math.hypot(car.x - g.cam.x, car.z - g.cam.z);
  const far = distantHull(distance, g.project(car.x, car.y, car.z).k, g.cam.visualTier ?? 2, plain.has(car.id));
  if (far) plain.add(car.id);
  else plain.delete(car.id);
  return far;
}

interface Corner {
  x: number;
  y: number;
  z: number;
  count: number;
}

/** The furthest a component can move is one cell. Shared positions on opposite
 * sides of a paint seam move to precisely the same point, but retain their own UV. */
export function weld(model: Model, cell: number): Model {
  const { vertices: src, texture } = model;
  const grid = new Map<number, Corner>();
  const refs: Corner[] = [];
  for (let i = 0; i < src.length; i += 8) {
    const x = src[i]!,
      y = src[i + 1]!,
      z = src[i + 2]!;
    // All workshop pieces fit in a ±4 metre box. 12 bits per coordinate at 1 cm or larger.
    const key = Math.round(x / cell) + 4096 * (Math.round(y / cell) + 4096 * Math.round(z / cell));
    let entry = grid.get(key);
    if (!entry) {
      entry = { x: 0, y: 0, z: 0, count: 0 };
      grid.set(key, entry);
    }
    entry.x += x;
    entry.y += y;
    entry.z += z;
    entry.count++;
    refs.push(entry);
  }
  for (const box of grid.values()) {
    box.x /= box.count;
    box.y /= box.count;
    box.z /= box.count;
  }
  let out = 0;
  const reduced = new Float32Array(src.length);
  for (let i = 0; i < refs.length; i += 3) {
    const a = refs[i]!,
      b = refs[i + 1]!,
      c = refs[i + 2]!;
    if (a === b || b === c || c === a) continue;
    for (let j = i; j < i + 3; j++) {
      const point = refs[j]!;
      reduced[out++] = point.x;
      reduced[out++] = point.y;
      reduced[out++] = point.z;
      for (let n = 3; n < 8; n++) reduced[out++] = src[j * 8 + n]!;
    }
  }
  // A thin fitting that would vanish entirely stays in its original form.
  return out && out < src.length ? { vertices: reduced.slice(0, out), texture } : model;
}

export function distanceRig<T extends Record<string, Model>>(rig: T, cell: number): T {
  return Object.fromEntries(Object.entries(rig).map(([part, mesh]) => [part, weld(mesh, cell)])) as T;
}
