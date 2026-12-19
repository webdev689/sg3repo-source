// The room supplies X-linear strips. Use the same surface for the camera's
// world, enemy feet, blast debris and all of the deck's painted transfers.
import { section } from '../passages.ts';
import type { G, Picture } from '../render/g.ts';
import type { Run } from '../run.ts';

export type Ramps = readonly Run['ramps'][number][];

export function deckLevel(ramps: Ramps, x: number, z: number): number {
  for (const strip of ramps) {
    if (x < strip.x0 || x > strip.x1 || z < strip.z0 || z > strip.z1) continue;
    if (x === strip.x1) return strip.y1;
    return strip.y0 + ((strip.y1 - strip.y0) * (x - strip.x0)) / (strip.x1 - strip.x0);
  }
  return ramps.length && ramps[0]!.z0 > 0 ? (section(z)?.y ?? 0) : 0;
}

/**
 * Run a panel along the grain of the original wreck deck. Its U axis points
 * along Z. Cut the other axis at each change of grade, preserving the exact
 * UVs at the seams. All strips run to the end walls of their own bay. Sample
 * at mid-depth so the final 6 cm under each wall do not dip under the trim.
 */
export function deckPatch(
  g: G,
  ramps: Ramps,
  material: Picture | string,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  lift = 0,
): void {
  const z = (z0 + z1) / 2;
  let x = x0;
  while (x < x1) {
    let next = x1;
    for (const strip of ramps) {
      if (z < strip.z0 || z > strip.z1) continue;
      if (strip.x0 > x && strip.x0 < next) next = strip.x0;
      if (strip.x1 > x && strip.x1 < next) next = strip.x1;
    }
    const y = deckLevel(ramps, x, z) + lift,
      end = deckLevel(ramps, next, z) + lift;
    const p = [x, y, z0] as const,
      q = [x, y, z1] as const,
      r = [next, end, z1] as const,
      s = [next, end, z0] as const;
    if (typeof material === 'string') g.quad(p, q, r, s, material);
    else g.tile(material, p, q, r, s, [0, (x - x0) / (x1 - x0), 1, (next - x0) / (x1 - x0)]);
    x = next;
  }
}
