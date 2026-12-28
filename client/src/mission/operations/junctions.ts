// Cut the approaches across the same level stations used by the road survey. One patch
// fills the opening, including the shoulders between adjacent roads, at the real grade.
import { mix, sm, tau } from '../field/kit.ts';
import type { FieldG, Picture, Point, Soil } from '../render/g.ts';
import { roadWidth } from './highways.ts';
import type { Operation, Road, Station } from './layout.ts';

type Height = Operation['height'];
type Surface = (across: number, lift?: number) => Point;
type Arm = {
  road: Road;
  first: boolean;
  at: number;
  width: number;
  angle: number;
  spread: number;
  point: Surface;
};
type Junction = { centre: Point; arms: Arm[] };
type Ends = {
  start: number;
  last: number;
  head?: Arm;
  tail?: Arm;
  gateStart?: Surface;
  gateEnd?: Surface;
  joins: Junction[];
};

export function crossSection(at: Station, dx: number, dz: number): Surface {
  const d = Math.hypot(dx, dz) || 1;
  return (u, lift = 0) => [at.x + (dz * u) / d, at.y + 0.06 + lift, at.z - (dx * u) / d];
}

export function vergeAt([x, y, z]: Point, outer: boolean, height?: Height): Point {
  const ground = height?.(x, z) ?? y - 0.28;
  return [x, outer ? Math.min(ground - 0.095, y - 0.18) : Math.min(y - 0.055, Math.max(y - 0.18, ground + 0.075)), z];
}

const gap = (a: Arm, b: Arm) => ((b.angle - a.angle + tau) % tau) - a.spread - b.spread;
const survey = new WeakMap<Road[], Map<Road, Ends>>();
const extent = (r: Road): Ends => ({ start: 0, last: Math.max(1, r.line.length - (r.minor ? 6 : 1)), joins: [] });

function junctions(op: Operation) {
  const ends = new Map<Road, Ends>();
  const nodes = new Map<number, Road[]>();
  for (const road of op.roads) {
    if (road.line.length < 2) continue;
    for (const id of [road.from, road.to]) {
      if (!nodes.has(id)) nodes.set(id, []);
      nodes.get(id)!.push(road);
    }
    if (!road.street) ends.set(road, extent(road));
  }
  for (const [id, links] of nodes) {
    const roads = links.filter((r) => !r.street);
    if (!roads.length || links.length < 2) continue;
    const owner = roads[0]!;
    const origin = owner.line.at(owner.from === id ? 0 : -1)!;
    if (roads.length === 1) {
      // Align the mouth with the city gate itself, even when its last few metres curve.
      const street = links.find((r) => r.street)!;
      const inside = street.line.at(street.from === id ? 1 : -2)!;
      const end = ends.get(owner)!;
      if (owner.from === id) end.gateStart = crossSection(origin, origin.x - inside.x, origin.z - inside.z);
      else end.gateEnd = crossSection(origin, inside.x - origin.x, inside.z - origin.z);
      continue;
    }
    // Close cuts on broad turns preserve more road paint. At a tight fork move the
    // cut out along the flat approach until even the toes of both banks are apart.
    let arms: Arm[] = [];
    for (let trim = 3; trim <= 6; trim++) {
      arms = roads.map((road) => {
        const first = road.from === id;
        const steps = Math.min(trim, Math.floor((extent(road).last - 1) * 0.5));
        const at = first ? steps : road.line.length - 1 - steps;
        const v = road.line[at]!,
          dx = v.x - origin.x,
          dz = v.z - origin.z;
        const width = roadWidth(op, road);
        return {
          road,
          first,
          at,
          width,
          angle: Math.atan2(dz, dx),
          spread: Math.atan2(width + 1.42, Math.hypot(dx, dz)),
          point: crossSection(v, first ? dx : -dx, first ? dz : -dz),
        };
      });
      arms.sort((a, b) => a.angle - b.angle);
      if (arms.every((a, i) => gap(a, arms[(i + 1) % arms.length]!) > 0.09)) break;
    }
    for (const arm of arms) {
      const end = ends.get(arm.road)!;
      if (arm.first) {
        end.start = arm.at;
        end.head = arm;
      } else {
        end.last = arm.at;
        end.tail = arm;
      }
    }
    ends.get(owner)!.joins.push({ centre: [origin.x, origin.y + 0.06, origin.z], arms });
  }
  return ends;
}

export function roadEnds(op: Operation | undefined, road: Road): Ends {
  if (!op) return extent(road);
  let result = survey.get(op.roads);
  if (!result) {
    result = junctions(op);
    survey.set(op.roads, result);
  }
  return result.get(road) ?? extent(road);
}

type Edge = { top: Point; bank: Point; foot: Point };
function lip(point: Surface, width: number, height: Height, side = 1): Edge {
  return {
    top: point(side * width),
    bank: vergeAt(point(side * (width + 0.32)), false, height),
    foot: vergeAt(point(side * (width + 0.32 + 1.1)), true, height),
  };
}

/** At each bearing blend the two straight road edges, rounding the outside of a
 * bend where the ray leaves both roads. Keep the three layers on the same ray. */
function corner([x, y, z]: Point, a: Arm, b: Arm, height: Height) {
  const opening = gap(a, b);
  const path = [lip(a.point, a.width, height, a.first ? -1 : 1)];
  for (let i = 1; i <= 8; i++) {
    const t = i / 9;
    const da = a.spread + opening * t,
      db = b.spread + opening * (1 - t);
    const angle = a.angle + da;
    const along = (d: number) => 1 / Math.sin(Math.min(Math.PI / 2, d));
    const blend = sm((t - 0.22) / 0.56);
    const width = mix(a.width, b.width, blend);
    const flare = 0.85 * sm(opening / 0.6) * sm((Math.PI - da - db) / 1.5) * Math.sin(Math.PI * t) ** 2;
    path.push(
      lip(
        (w) => {
          const r = mix((a.width + w - width) * along(da), (b.width + w - width) * along(db), blend) + flare;
          return [x + Math.cos(angle) * r, y, z + Math.sin(angle) * r];
        },
        width,
        height,
      ),
    );
  }
  path.push(lip(b.point, b.width, height, b.first ? 1 : -1));
  return path;
}

/** Emit each junction once, using the unmarked aggregate at the end of the atlas.
 * Radial rings keep the grain small on large intersections. The outermost ring
 * shares each mouth edge verbatim with its road, without a stacked apron or a gap. */
export function paveJoin(
  g: FieldG,
  { centre, arms }: Junction,
  sheet: Picture,
  verge: Picture,
  height: Height,
  earth: (x: number, z: number) => Soil,
  tile: FieldG['tile'] = g.tile.bind(g),
) {
  const rim: Point[] = [];
  const soil = ([x, , z]: Point) => earth(x, z);
  arms.forEach((a, i) => {
    const path = corner(centre, a, arms[(i + 1) % arms.length]!, height);
    for (const p of path) rim.push(p.top);
    for (let j = 1; j < path.length; j++) {
      const p = path[j - 1]!,
        q = path[j]!;
      tile(verge, p.top, p.bank, q.bank, q.top, [0.037, 0.001, 0.08, 0.017]);
      g.ground(p.bank, p.foot, q.bank, soil(p.bank), soil(p.foot), soil(q.bank));
      g.ground(p.foot, q.foot, q.bank, soil(p.foot), soil(q.foot), soil(q.bank));
    }
  });
  let outside = rim;
  const rings = Math.max(...arms.map((a) => (a.first ? a.at : a.road.line.length - 1 - a.at)));
  for (let k = rings - 1; k > 0; k--) {
    const inside = rim.map<Point>((p) => [
      mix(centre[0], p[0], k / rings),
      mix(centre[1], p[1], k / rings),
      mix(centre[2], p[2], k / rings),
    ]);
    outside.forEach((a, i) => {
      const j = (i + 1) % rim.length,
        b = outside[j]!;
      const width = Math.min(0.97, 0.025 + Math.hypot(b[0] - a[0], b[2] - a[2]) / 12);
      tile(sheet, a, b, inside[j]!, inside[i]!, [0.02, 0.001, width, 0.017]);
    });
    outside = inside;
  }
  // The renderer splits a tile on its first diagonal, here the middle radius.
  for (let i = 0; i < outside.length; i += 2)
    tile(sheet, centre, outside[i]!, outside[i + 1]!, outside[(i + 2) % outside.length]!, [0.39, 0.001, 0.61, 0.017]);
}
