import type { Point } from '../render/g.ts';
import { fittedStrips } from './contactStrips.ts';
import { convexHull } from './propHull.ts';
import { rockProfile } from './rocks.ts';
import type { Stand } from './structures.ts';

/** Intersect the near mesh with a horizontal plane, including the diagonal of each side's two triangles. */
function section(rows: ReturnType<typeof rockProfile>['rows'], y: number) {
  const points: [number, number][] = [];
  const cut = (a: Point, b: Point) => {
    if (a[1] > y === b[1] > y) return;
    const t = (y - a[1]) / (b[1] - a[1]);
    points.push([a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]);
  };
  for (let i = 1; i < rows.length; i++) {
    const low = rows[i - 1]!.ring,
      high = rows[i]!.ring;
    for (let j = 0; j < low.length; j++) {
      const next = (j + 1) % low.length;
      cut(low[j]!, high[j]!);
      cut(low[j]!, high[next]!);
      cut(high[j]!, high[next]!);
    }
  }
  return convexHull(points);
}

/** A leaning outcrop is solid where its foot shows, not where its crown will be metres overhead.
 *  Fit the first course at body height and the higher courses independently, in the same order at every LOD. */
export function rockContacts(
  layers: readonly (readonly Point[])[],
  seed: number,
  ground: (x: number, z: number) => number,
  foot: number,
  top: number,
  yaw: number,
  kind: 'stone' | 'pillar' | 'roof',
  contact: (stand: Stand) => void,
) {
  const height = top - foot,
    roof = kind === 'roof';
  if (height <= 0.5 && !roof) return;
  const { rows } = rockProfile(layers, seed),
    root = Math.min(...rows[0]!.ring.map((p) => p[1])),
    // A shelter's pillars stay upright. Only freestanding spires can lean out across the path.
    courses = kind === 'stone' ? Math.min(5, Math.ceil(height / 5)) : 1;
  for (let i = 0; i < courses; i++) {
    const bottom = foot + (height * i) / courses,
      high = foot + (height * (i + 1)) / courses,
      y = bottom + (i || roof ? (high - bottom) / 2 : Math.min(1.05, (high - bottom) * 0.55));
    // On the downhill side the bare toe may be several metres below the centre. Take the first cut
    // relative to the soil at each vertex, stopping short of the next course on the high side.
    const base = !i && !roof && height > 3;
    const cut = base
      ? rows.map(({ ring, layer }) => ({
          layer,
          ring: ring.map(([x, v, z]): Point => [x, v - Math.min(high - 0.3, ground(x, z) + 1.05), z]),
        }))
      : rows;
    fittedStrips(section(cut, base ? 0 : y), i ? bottom - 0.003 : root, high, yaw, (stand) => {
      // High overhangs must stop rounds but leave the ground underneath open.
      if (roof || (i && bottom - 0.003 > ground(stand.x, stand.z) + 2)) stand.ceiling = true;
      contact(stand);
    });
  }
}
