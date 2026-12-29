// The room and the page survey the same line. No camera position, mutable war data or runtime random numbers enter it.
import { AFTER_TAG, After } from '../../../../shared/war/aftermath.ts';
import type { FieldOrder } from '../../../../shared/war/cause.ts';
import { FACTIONS } from '../../../../shared/war/war.ts';
import { distance, type XZ } from './land.ts';
import type { Bytes } from './missionGround.ts';
import type { OpenGround } from './sortiePlan.ts';

const conditions = After.power | After.engineers | After.infested | After.intel | After.crossing;
const regions: readonly FieldOrder['region'][] = ['held', 'contested', 'lost', 'overrun', 'axis'];

/** A local run outside a campaign has no live front or commander pledge. */
export const localLine = (seed: number): FieldOrder => ({
  region: 'contested',
  ours: FACTIONS[(seed >>> 0) % FACTIONS.length]!,
});

/** Extension after the last search container, as the rules read it. */
export function fieldOrders(out: Bytes, field: FieldOrder, posts: readonly XZ[]) {
  out.whole(0x46524e54, regions.indexOf(field.region), FACTIONS.indexOf(field.ours), posts.length);
  for (const post of posts) out.point(post);
  // The extension also opts a new practice mission into engineering and distress calls.
  const flags = field.after ?? 0;
  if ((flags & conditions) !== flags) throw new RangeError('Invalid field conditions');
  return out.whole(AFTER_TAG, flags).done();
}

/** Look for a flat apron with a clear way out, then a smaller spot for troops on foot.
 * A way out reserves space for deployment only. Drivers choose their own routes. */
export interface Section extends XZ {
  readonly road?: XZ;
}
function drive(ground: OpenGround, id: number) {
  for (const [i, j] of [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const) {
    let open = true;
    for (let k = 1; k <= 6 && open; k++) open = ground.flat(ground.step(id, i * k, j * k));
    if (open) return ground.place(ground.step(id, i * 6, j * 6));
  }
  return undefined;
}

/** One section per crossing, moved aside to avoid mission machinery, loot and other sections. Prefer opposite
 * flanks on successive stretches so a single firing line cannot cover the entire mission. */
export function sections(
  ground: OpenGround,
  crossings: readonly (readonly [XZ, XZ])[],
  keep: readonly XZ[],
  inside: (at: XZ) => boolean,
  town = false,
) {
  const posts: Section[] = [];
  for (const [n, [a, b]] of crossings.entries()) {
    const far = Math.max(1, distance(a, b)),
      offset = (town ? 9 : 24) * (n % 2 ? -1 : 1),
      mid = {
        x: (a.x + b.x) / 2 - ((b.z - a.z) * offset) / far,
        z: (a.z + b.z) / 2 + ((b.x - a.x) * offset) / far,
      },
      centre = ground.near(mid),
      search = town ? 16 : 42;
    let best: Section | undefined,
      score = Infinity;
    for (let j = -search; j <= search; j++)
      for (let i = -search; i <= search; i++) {
        const id = ground.step(centre, i, j);
        if (!ground.outdoors(id)) continue;
        const at = ground.place(id),
          gap = distance(mid, at);
        if (gap >= score || !inside(at) || posts.some((p) => distance(p, at) < (town ? 23 : 70))) continue;
        if (keep.some((p) => distance(p, at) < (town ? 9 : 16))) continue;
        const flat = ground.flat(id),
          road = flat ? drive(ground, id) : undefined;
        if (!flat && !town) continue;
        const cost = gap + (road ? 0 : flat ? 12 : 24);
        if (cost < score) [best, score] = [road ? { ...at, road } : at, cost];
      }
    if (best) posts.push(best);
  }
  return posts;
}
