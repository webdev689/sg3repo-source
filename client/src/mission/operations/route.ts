// Map review only. Follow the issued orders in sequence, allowing each leg to use
// any open road in either direction. A trail joins the network only at its pads.
import { distance, step, type XZ } from './land.ts';
import type { Operation, Site } from './layout.ts';

type Point = XZ & { y: number };
type Link = { from: number; to: number; line: Point[]; length: number; road: number };
type Network = Map<number, Link[]>;
type Route = {
  points: Point[];
  distance: number;
  ascent: number;
  legs: { from: Site; to: Site; distance: number }[];
};

// A map can try every road closure before displaying one detour. Keep its original
// graph independent of each query and share the road links with the walking graph.
const plans = new WeakMap<Operation, { drive: Network; foot?: Network }>();
function link(graph: Network, from: number, to: number, line: Point[], length: number, road = -1) {
  if (from === to || line.length < 2) return;
  graph.get(from)!.push({ from, to, line, length, road });
  graph.get(to)!.push({ from: to, to: from, line: line.toReversed(), length, road });
}
function network(op: Operation, walking: boolean): Network {
  let plan = plans.get(op);
  if (!plan) {
    const drive: Network = new Map(op.nodes.map(({ id }) => [id, []]));
    op.roads.forEach(({ from, to, line, length }, i) => link(drive, from, to, line, length, i));
    plan = { drive };
    plans.set(op, plan);
  }
  if (!walking || !op.trails.length) return plan.drive;
  if (plan.foot) return plan.foot;
  const graph: Network = new Map();
  for (const [id, edges] of plan.drive) graph.set(id, edges.slice());
  // A trail can cross a site without joining it. Only the exact surveyed ends register as links.
  const padAt = (p: XZ) => op.sites.find((site) => distance(site, p) < 1e-6);
  for (const trail of op.trails) {
    if (trail.length < 2) continue;
    const from = padAt(trail[0]!),
      to = padAt(trail.at(-1)!);
    if (!from || !to || from.id === to.id) continue;
    const line: Point[] = [];
    let length = 0;
    function visit({ x, z }: XZ) {
      const prev = line.at(-1);
      if (prev) {
        const run = distance(prev, { x, z });
        if (run === 0) return;
        length += run;
        // Both diagonals meet the two-metre contact at the centre of a detailed
        // cell. A rise or dip here contributes to ascent even on the old seam.
        if (Math.abs(x - prev.x) === step && Math.abs(z - prev.z) === step) {
          const u = (x + prev.x) / 2,
            v = (z + prev.z) / 2;
          line.push({ x: u, z: v, y: op.height(u, v) });
        }
      }
      line.push({ x, z, y: op.height(x, z) });
    }
    visit(from);
    trail.forEach(visit);
    visit(to);
    link(graph, from.id, to.id, line, length);
  }
  plan.foot = graph;
  return graph;
}

// Fewer than twenty sites and junctions. Linear selection keeps ties in map order.
function shortest(graph: Network, start: number, end: number, blocked: number): Link[] | undefined {
  const open = new Set(graph.keys());
  const cost = new Map([[start, 0]]);
  const via = new Map<number, Link>();
  while (open.size) {
    let best = Infinity,
      current = -1;
    for (const id of open) {
      const value = cost.get(id) ?? Infinity;
      if (value < best) {
        current = id;
        best = value;
      }
    }
    if (current < 0) break;
    if (current === end) {
      const links: Link[] = [];
      for (let node = end; node !== start;) {
        const link = via.get(node)!;
        links.unshift(link);
        node = link.from;
      }
      return links;
    }
    open.delete(current);
    for (const link of graph.get(current)!) {
      if (blocked >= 0 && link.road === blocked) continue;
      const candidate = best + link.length;
      if (candidate >= (cost.get(link.to) ?? Infinity)) continue;
      cost.set(link.to, candidate);
      via.set(link.to, link);
    }
  }
  return undefined;
}

/** Plan-view metres match the road measurements. Count only positive vertical gain,
 * using the deck on a bridge even where the terrain is submerged. */
export function planRoute(op: Operation, mode: 'drive' | 'foot', blocked = -1): Route {
  const graph = network(op, mode === 'foot');
  const result: Route = { points: [], distance: 0, ascent: 0, legs: [] };
  for (let i = 1; i < op.itinerary.length; i++) {
    const from = op.itinerary[i - 1]!,
      to = op.itinerary[i]!;
    const path = shortest(graph, from.id, to.id, blocked);
    if (!path) return { points: [], distance: 0, ascent: 0, legs: [] };
    let length = 0;
    for (const link of path) {
      length += link.length;
      for (let j = result.points.length ? 1 : 0; j < link.line.length; j++) {
        const { x, y, z } = link.line[j]!;
        const previous = result.points.at(-1);
        if (previous) result.ascent += Math.max(0, y - previous.y);
        result.points.push({ x, y, z });
      }
    }
    result.distance += length;
    result.legs.push({ from, to, distance: length });
  }
  return result;
}
