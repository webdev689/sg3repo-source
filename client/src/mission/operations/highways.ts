// One through highway per district. Its path is independent of the player's orders and
// direction of travel. A change of orders shares the same road array and survey.
import { distance, type XZ } from './land.ts';
import type { Operation, Road, Station } from './layout.ts';

type Roads = Pick<Operation, 'roads'>;
type Leg = { road: Road; reverse: boolean; from: number; to: number; start: Station; finish: Station; cost: number };
export type Highway = {
  readonly legs: readonly Leg[];
  readonly line: readonly Station[];
  readonly length: number;
};

const cache = new WeakMap<Road[], Highway>();

function direction(a: XZ, b: XZ) {
  const run = Math.max(0.01, distance(a, b));
  return { x: (b.x - a.x) / run, z: (b.z - a.z) / run };
}
function turn(a: XZ, b: XZ, c: XZ) {
  const u = direction(a, b),
    v = direction(b, c);
  return 1 - (u.x * v.x + u.z * v.z);
}

// Measure corners far enough apart to miss the survey's short station-to-station jitter.
// Crossing a river is fine. A run of sharp turns and steep approaches is less suitable.
function bends({ line }: Road) {
  let cost = 0;
  for (let i = 5; i + 5 < line.length; i += 5) {
    const a = line[i - 5]!,
      b = line[i]!,
      c = line[i + 5]!;
    cost += 45 * turn(a, b, c) + Math.max(0, Math.abs(b.y - a.y) - distance(a, b) * 0.09) * 4;
  }
  return cost;
}

function survey(roads: Road[]): Highway {
  const out = new Map<number, Leg[]>();
  for (const road of roads) {
    if (road.minor || road.street || road.line.length < 2) continue;
    const cost = bends(road);
    for (const reverse of [false, true]) {
      const from = reverse ? road.to : road.from,
        to = reverse ? road.from : road.to;
      const start = road.line.at(reverse ? -1 : 0)!,
        finish = road.line.at(reverse ? 0 : -1)!;
      if (!out.has(from)) out.set(from, []);
      out.get(from)!.push({ road, reverse, from, to, start, finish, cost });
    }
  }
  const route: Leg[] = [];
  let legs: Leg[] = [],
    best = -Infinity,
    length = 0;
  // A highway should reach a different part of the district. Reward separation and useful
  // intermediate junctions. Reject loops, double backs and turning into a service spur.
  function extend(leg: Leg, run: number, cost: number) {
    if (route.some(({ from }) => from === leg.to)) return;
    const last = route.at(-1);
    if (last) {
      const a = last.road.line,
        b = leg.road.line;
      const bearing = turn(a.at(last.reverse ? 1 : -2)!, leg.start, b.at(leg.reverse ? -2 : 1)!);
      cost += bearing ** 2 * 205;
    }
    run += leg.road.length;
    cost += leg.cost;
    route.push(leg);
    const reach = distance(route[0]!.start, leg.finish);
    const score = 1.35 * reach + 0.14 * run - 0.52 * (run - reach) + 105 * route.length - cost;
    if (
      legs.length === 0 ||
      (route.length >= 2 && legs.length === 1) ||
      (score > best && (route.length >= 2 || legs.length === 1))
    ) {
      best = score;
      legs = route.slice();
      length = run;
    }
    if (route.length < 6) for (const next of out.get(leg.to) ?? []) extend(next, run, cost);
    route.pop();
  }
  for (const choices of out.values()) for (const leg of choices) extend(leg, 0, 0);
  const line = legs.flatMap(({ road, reverse }, i) => (reverse ? road.line.toReversed() : road.line).slice(i ? 1 : 0));
  return { legs, line, length };
}

export function highway({ roads }: Roads): Highway {
  let result = cache.get(roads);
  if (!result) {
    result = survey(roads);
    cache.set(roads, result);
  }
  return result;
}
export function isHighway(op: Roads, road: Road) {
  return highway(op).legs.some((leg) => leg.road === road);
}
/** Metres from the crown to the paved edge. Bridge decks and gate openings have their own narrower limits. */
export function roadWidth(op: Roads, road: Road) {
  return road.minor ? 3.5 : isHighway(op, road) ? 6.25 : 5;
}
