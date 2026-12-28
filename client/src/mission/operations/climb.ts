// Two opposing arcs carry a road along the face of a hill, before turning
// back across the next shelf. The radius is measured in metres, independent
// of the spacing of the stations used later to grade and draw the road.
import { distance, type XZ } from './land.ts';
import { setback, type Corridor } from './network.ts';
import type { Node } from './layout.ts';

export function climb(
  a: Node,
  b: Node,
  centre: number,
  side: number,
  near: Corridor[],
  sites: XZ[],
  limit: number,
  wide = false,
) {
  const length = distance(a, b),
    ux = (b.x - a.x) / length,
    uz = (b.z - a.z) / length;
  const angle = wide ? 1.27 : 1.12,
    radius = wide ? 44 : 36,
    bend = radius * (1 - Math.cos(angle)),
    run = wide ? 35 : 26;
  const traverse = 2 * (run + bend / Math.sin(angle));
  const span = 6 * radius * Math.sin(angle) + (2 * run + traverse) * Math.cos(angle);
  if (length < span + 140) return;
  const lead = Math.max(70, Math.min(length - span - 70, centre - span / 2));
  const handles: XZ[] = [a];
  let x = 0,
    z = 0,
    heading = 0;
  // Integrate straight traverses and tangent circular turns. Short handles
  // preserve the turning radius where spline interpolation crosses a seam.
  function piece(metres: number, turn = 0) {
    const n = Math.ceil(metres / 11);
    for (let i = 1; i <= n; i++) {
      const theta = heading + (turn * i) / n;
      const u =
        x + (turn ? ((Math.sin(theta) - Math.sin(heading)) * metres) / turn : (Math.cos(heading) * metres * i) / n);
      const v =
        z + (turn ? ((Math.cos(heading) - Math.cos(theta)) * metres) / turn : (Math.sin(heading) * metres * i) / n);
      const p = { x: a.x + ux * u - side * uz * v, z: a.z + uz * u + side * ux * v };
      if (Math.abs(v) > 1) {
        if (Math.max(Math.abs(p.x), Math.abs(p.z)) > limit || sites.some((q) => distance(p, q) < 91)) return false;
        // Leave the neighbouring right of way its full share of the corridor.
        const axis = { x: a.x + ux * u, z: a.z + uz * u };
        if (near.some((line) => Math.abs(v) + 12 > 0.435 * setback(axis, line))) return false;
      }
      handles.push(p);
      if (i === n) {
        x = u;
        z = v;
        heading = theta;
      }
    }
    return true;
  }
  if (
    !piece(lead) ||
    !piece(radius * angle, angle) ||
    !piece(run) ||
    !piece(2 * radius * angle, -2 * angle) ||
    !piece(traverse) ||
    !piece(2 * radius * angle, 2 * angle) ||
    !piece(run) ||
    !piece(radius * angle, -angle) ||
    !piece(length - x)
  )
    return;
  handles[handles.length - 1] = b;
  return handles;
}
