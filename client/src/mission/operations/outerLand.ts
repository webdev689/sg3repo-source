// The ground beyond the graded region. Its actual triangles belong to the drawing and the rules alike.
import { mix } from '../field/kit.ts';
import type { Point } from '../render/g.ts';
import { step } from './land.ts';

/** The same backdrop vertices feed the drawn mountains and the flight survey. */
export function backdropAxis(extent: number) {
  const axis: number[] = [];
  for (let t = -extent - 1056; t <= extent + 1056; t += Math.abs(t + 0.5) < extent + 224 ? 16 : 32) axis.push(t);
  return axis;
}

/** Each cell is two triangles, except for the fan meeting the finer grid along the seam. */
export function backdropFaces<Node extends { readonly p: Point }>(
  extent: number,
  [a, b, c, d]: readonly [Node, Node, Node, Node],
  node: (x: number, z: number) => Node,
  tri: (a: Node, b: Node, c: Node) => void,
) {
  const inside = (x: number, z: number) => Math.abs(x) <= extent && Math.abs(z) <= extent;
  const edge = ([p, q]: readonly [Node, Node]) => inside(p.p[0], p.p[2]) && inside(q.p[0], q.p[2]);
  const seam = (
    [
      [a, b, c, d],
      [c, d, a, b],
      [a, c, b, d],
      [b, d, a, c],
    ] as const
  ).find(([p, q]) => edge([p, q]));
  if (!seam) {
    tri(a, c, b);
    tri(b, c, d);
    return;
  }
  const [from, to, near, far] = seam,
    steps = 16 / step;
  const rim = Array.from({ length: steps + 1 }, (_unused, k) =>
    node(mix(from.p[0], to.p[0], k / steps), mix(from.p[2], to.p[2], k / steps)),
  );
  for (let k = 0; k < steps; k++) tri(k < steps / 2 ? near : far, rim[k]!, rim[k + 1]!);
  tri(near, rim[steps / 2]!, far);
}

/** Cache the faces of just the outer cells reached by this mission. The region's own height sampler
 * clamps to its last row, so using that beyond the seam would let a soldier walk through a mountain. */
export function terrainHeight(extent: number, inside: (x: number, z: number) => number, raw: typeof inside) {
  const axis = backdropAxis(extent),
    end = axis.at(-1)!;
  // Each interval consists of one or two 16 m bins. A point on an edge can use either adjacent face.
  const slots = new Uint16Array((2 * end) / 16);
  for (let n = 0; n < axis.length - 1; n++) slots.fill(n, (axis[n]! + end) / 16, (axis[n + 1]! + end) / 16);
  // Take the floor before shifting. Adding the origin first can round a point just west of an edge into the next cell.
  const index = (v: number) => slots[Math.floor(v / 16) + end / 16]!;
  const node = (x: number, z: number) => ({
    p: [x, Math.max(Math.abs(x), Math.abs(z)) <= extent ? inside(x, z) : raw(x, z), z] as const,
  });
  type Face = readonly [Point, Point, Point];
  const cells = new Map<number, Face[]>();
  return (x: number, z: number) => {
    const far = Math.max(Math.abs(x), Math.abs(z));
    if (far <= extent) return inside(x, z);
    if (!(far < end)) return raw(x, z);
    const i = index(x),
      j = index(z),
      id = j * axis.length + i;
    let faces = cells.get(id);
    if (!faces) {
      const x0 = axis[i]!,
        x1 = axis[i + 1]!,
        z0 = axis[j]!,
        z1 = axis[j + 1]!;
      const made: Face[] = [];
      backdropFaces(extent, [node(x0, z0), node(x1, z0), node(x0, z1), node(x1, z1)], node, (a, b, c) =>
        made.push([a.p, b.p, c.p]),
      );
      cells.set(id, made);
      faces = made;
    }
    for (const [a, b, c] of faces) {
      const bx = b[0] - a[0],
        bz = b[2] - a[2],
        cx = c[0] - a[0],
        cz = c[2] - a[2],
        det = bx * cz - bz * cx,
        u = ((x - a[0]) * cz - (z - a[2]) * cx) / det,
        v = ((z - a[2]) * bx - (x - a[0]) * bz) / det;
      if (u >= -1e-12 && v >= -1e-12 && u + v <= 1 + 1e-12) return a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]);
    }
    throw Error('Ground missing between backdrop faces');
  };
}
