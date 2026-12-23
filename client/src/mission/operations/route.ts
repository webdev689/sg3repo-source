// Map review only. Follow the issued orders in sequence, allowing each leg to use
// any open road in either direction. A trail joins the network only at its pads.
import { distance, step, type XZ } from './land.ts';
import type { Operation, Site } from './layout.ts';

type Point = XZ & { y: number };
type Link = { from: number; to: number; line: Point[]; length: number };
type Network = Map<number, Link[]>;
type Route = {
  points: Point[];
  distance: number;
  ascent: number;
  legs: { from: Site; to: Site; distance: number }[];
};

function network(op: Operation, walking: boolean, blocked: number): Network {
  const graph: Network = new Map(op.nodes.map(({ id }) => [id, []]));
  function link(from: number, to: number, line: Point[], length: number) {
    if (from === to || line.length < 2) return;
    graph.get(from)!.push({ from, to, line, length });
    graph.get(to)!.push({ from: to, to: from, line: line.toReversed(), length });
  }
  op.roads.forEach(({ from, to, line, length }, i) => {
    if (i !== blocked) link(from, to, line, length);
  });
  if (!walking) return graph;
  const nearest = (p: XZ) => op.sites.reduce((a, b) => (distance(a, p) <= distance(b, p) ? a : b));
  for (const trail of op.trails) {
    if (trail.length < 2) continue;
    const from = nearest(trail[0]!),
      to = nearest(trail.at(-1)!);
    const line: Point[] = [];
    let length = 0;
    function visit({ x, z }: XZ) {
      const prev = line.at(-1);
      if (prev) {
        const run = distance(prev, { x, z });
        if (run === 0) return;
        length += run;
        // A NW–SE step cuts the terrain's NE–SW triangle seam. Sample the
        // bend in that face pair or a mid-step climb disappears from the tally.
        if (Math.abs(x - prev.x) === step && x - prev.x === z - prev.z) {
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
    link(from.id, to.id, line, length);
  }
  return graph;
}

// Fewer than twenty sites and junctions. Linear selection keeps ties in map order.
function shortest(graph: Network, start: number, end: number): Link[] | undefined {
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
  const graph = network(op, mode === 'foot', blocked);
  const result: Route = { points: [], distance: 0, ascent: 0, legs: [] };
  for (let i = 1; i < op.itinerary.length; i++) {
    const from = op.itinerary[i - 1]!,
      to = op.itinerary[i]!;
    const path = shortest(graph, from.id, to.id);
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
