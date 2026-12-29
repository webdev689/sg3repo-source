// Where an open road is drawn: on the ground the rules stand a soldier on, so that boots, wheels and the dark under
// them meet its surface. The rules' own line stays as it was surveyed; only what is painted is laid here.
import { mix } from '../field/kit.ts';
import type { Point } from '../render/g.ts';
import { sunk } from './decks.ts';
import { groundMark } from './groundMark.ts';
import { roadWidth } from './highways.ts';
import type { Operation, Road, Station } from './layout.ts';

/** How far a road's surface is above its drawn line, and above the ground it lies on, metres. */
export const surface = 0.06,
  proud = 0.004;
export type Surface = (across: number, lift?: number) => Point;
export function crossSection(at: Station, dx: number, dz: number): Surface {
  const d = Math.hypot(dx, dz) || 1;
  return (u, lift = 0) => [at.x + (dz * u) / d, at.y + surface + lift, at.z - (dx * u) / d];
}

/** Twice the area of a triangle in plan. */
const area = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);

/** Each station on the ground, or on its bridge's deck, and as much higher as keeps the ground under the paving's own
 *  triangles from coming up through them. */
function laid({ height }: Operation, line: readonly Station[], half: number): Station[] {
  const y = line.map((p) => Math.max(height(p.x, p.z), p.bridge ? p.y - sunk : -Infinity));
  const edges = line.map((p, i) => {
    const [a, b] = [line[i - 1] ?? p, line[i + 1] ?? p],
      at = crossSection(p, b.x - a.x, b.z - a.z);
    return [at(-half), at(half)] as const;
  });
  /** The ground's own corners and creases under each panel, `t` of the way from one station to the next. */
  const bumps: { i: number; t: number; top: number }[] = [];
  for (let i = 1; i < line.length; i++) {
    const [[a, b], [d, c]] = [edges[i - 1]!, edges[i]!];
    const under = (panel: Point[], along: (p: Point) => number) => {
      const tri = (...points: unknown[]) => {
        for (const p of points.slice(0, 3) as Point[]) bumps.push({ i, t: along(p), top: p[1] });
      };
      groundMark({ tri }, height, panel, 0, 0);
    };
    under([a, b, c], (p) => area(a, b, p) / area(a, b, c));
    under([a, c, d], (p) => 1 - area(c, d, p) / area(c, d, a));
  }
  // Those nearest a station first, as they are its own to clear. Those between two are shared.
  bumps.sort((p, q) => Math.abs(q.t - 0.5) - Math.abs(p.t - 0.5));
  for (const { i, t, top } of bumps) {
    const over = top - mix(y[i - 1]!, y[i]!, t);
    if (over <= 0) continue;
    const share = over / (t ** 2 + (1 - t) ** 2);
    y[i - 1]! += share * (1 - t);
    y[i]! += share * t;
  }
  return line.map((p, i) => ({ ...p, y: y[i]! + proud - surface }));
}

const beds = new WeakMap<Road[], Map<Road, readonly Station[]>>();
/** A road's line as it is drawn, `surface` under its paving. */
export function roadBed(op: Operation, road: Road): readonly Station[] {
  const found = beds.get(op.roads) ?? new Map<Road, readonly Station[]>(),
    bed = found.get(road) ?? laid(op, road.line, roadWidth(op, road));
  beds.set(op.roads, found.set(road, bed));
  return bed;
}
