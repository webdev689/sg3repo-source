// Intersect a short track or field strip with the same diagonal and grid planes
// used by the field. A corner-only height query can leave a strip suspended
// above a hollow, or buried where a ridge cuts the middle of a quad.
import { step, type XZ } from './land.ts';
import type { G, Point, Colour } from '../render/g.ts';

type Clip = (p: XZ) => number;
function cut(points: XZ[], signed: Clip) {
  const result: XZ[] = [];
  if (!points.length) return result;
  let a = points.at(-1)!,
    sa = signed(a);
  for (const b of points) {
    const sb = signed(b);
    if (sa * sb < 0) {
      const t = sa / (sa - sb);
      result.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
    if (sb >= 0) result.push(b);
    a = b;
    sa = sb;
  }
  return result;
}

export function groundMark(
  g: Pick<G, 'tri'>,
  height: (x: number, z: number) => number,
  corners: Point[],
  colour: Colour,
  lift = 0.008,
  within?: Clip,
) {
  onGround(height, corners, lift, within, (a, b, c) => g.tri(a, b, c, colour));
}

/** Gives each triangle of a flat shape as it lies on the ground, `lift` above it, where `within` is not negative. */
export function onGround(
  height: (x: number, z: number) => number,
  corners: readonly Point[],
  lift: number,
  within: Clip | undefined,
  lay: (a: Point, b: Point, c: Point) => void,
) {
  const polygon = corners.map(([x, , z]) => ({ x, z }));
  const xs = polygon.map((p) => p.x),
    zs = polygon.map((p) => p.z);
  const snap = (n: number) => Math.floor(n / step) * step;
  const maxX = Math.max(...xs),
    maxZ = Math.max(...zs);
  for (let x = snap(Math.min(...xs)); x < maxX; x += step) {
    const column = cut(
      cut(polygon, (p) => p.x - x),
      (p) => x + step - p.x,
    );
    if (column.length < 3) continue;
    for (let z = snap(Math.min(...zs)); z < maxZ; z += step) {
      const cell = cut(
        cut(column, (p) => p.z - z),
        (p) => z + step - p.z,
      );
      if (cell.length < 3) continue;
      for (const side of [-1, 1]) {
        const half = cut(cell, (p) => side * (x + z + step - p.x - p.z));
        const pts = (within ? cut(half, within) : half).map(({ x, z }): Point => [x, height(x, z) + lift, z]);
        for (let j = 2; j < pts.length; j++) {
          const a = pts[0]!,
            b = pts[j - 1]!,
            c = pts[j]!;
          if (Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) > 1e-8) lay(a, b, c);
        }
      }
    }
  }
}
