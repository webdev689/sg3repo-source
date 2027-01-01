import type { City } from './raumData.ts';

// The baked mesh is an unindexed triangle list. Each vertex carries position,
// normal, colour, UV and material in the same 12 floats used by the shadow pass.
const stride = 12;
const triangle = 3 * stride;
type Polygon = Float32Array[];
type Fragment = [Float32Array, Float32Array, Float32Array];
type Plane = readonly [axis: 0 | 1 | 2, edge: number, inward: number];

function opening(x: number, side: number, near: number, far: number, width: number) {
  const left = Math.fround(x - width);
  const right = Math.fround(x + width);
  const start = side < 0 ? -far : near;
  const end = side < 0 ? -near : far;
  const planes: Plane[] = [
    [0, left, 1],
    [0, right, -1],
    [2, start, 1],
    [2, end, -1],
    [1, 0, 1],
  ];
  return { left, right, start, end, planes };
}

const cuts = [-15.5, 15.5].flatMap((x) =>
  [-1, 1].flatMap((side) => [opening(x, side, 24, 32, 3.1), opening(x, side, 32, 72, 10.7)]),
);
cuts.push(opening(0, 1, 24.8, 72, 4.8));

// The baked Arrivals double doors are a separate mesh and a single solid,
// independent of the perimeter. Keep the header, side piers and padded jambs.
const doorway = opening(0, 1, 24.26, 26.34, 2.87);
doorway.planes.push([1, 4.02, -1]);
// The label of the lift those doors served. The avenue's own header hangs across its lower half.
const liftSign = opening(0, 1, 24.76, 24.78, 2.7);
liftSign.planes.push([1, 4.2, 1], [1, 5, -1]);
function openArrivals(city: City) {
  const wall = city.blocks.find(
    ({ x, z, w, d }) =>
      Math.abs(x) < 0.01 && Math.abs(z - 25.45) < 0.01 && Math.abs(w - 17.9) < 0.01 && Math.abs(d - 1.7) < 0.01,
  );
  if (!wall) return;
  const w = wall.w / 2 - doorway.right;
  const x = doorway.right + w / 2;
  city.blocks.push({ ...wall, x, w });
  Object.assign(wall, { x: -x, w });
}

// Keep the outside of each plane and pass the inside on to the next one.
// Discard only the final intersection. The pieces retain the original winding,
// including on long walls where no original vertex falls inside the street.
function subtract(face: Polygon, planes: Plane[], pieces: Polygon[]) {
  for (const [axis, edge, inward] of planes) {
    if (face.every((point) => (point[axis]! - edge) * inward <= 0)) {
      pieces.push(face);
      return;
    }
    if (face.every((point) => (point[axis]! - edge) * inward >= 0)) continue;
    const inside: Polygon = [];
    const outside: Polygon = [];
    let a = face[face.length - 1]!;
    for (const b of face) {
      const from = (a[axis]! - edge) * inward;
      const to = (b[axis]! - edge) * inward;
      if (from * to < 0) {
        const ratio = from / (from - to);
        const hit = new Float32Array(stride);
        for (let i = 0; i < stride; i++) hit[i] = a[i]! + ratio * (b[i]! - a[i]!);
        hit[axis] = edge;
        outside.push(hit);
        inside.push(hit);
      }
      if (to >= 0) inside.push(b);
      if (to <= 0) outside.push(b);
      a = b;
    }
    pieces.push(outside);
    face = inside;
  }
}

// Magnitude of the cross product, used only for a sparse replacement mesh
// that lacks enough discarded triangles to hold all the clipped fragments.
function doubleArea([origin, a, b]: Fragment) {
  const x = a[0]! - origin[0]!,
    y = a[1]! - origin[1]!,
    z = a[2]! - origin[2]!;
  const deltaX = b[0]! - origin[0]!,
    deltaY = b[1]! - origin[1]!,
    deltaZ = b[2]! - origin[2]!;
  return Math.hypot(y * deltaZ - z * deltaY, z * deltaX - x * deltaZ, x * deltaY - y * deltaX);
}

export function cutDistrictPaths(city: City, vertices: Float32Array): void {
  const avenue = city.parts.some((part) => part.id === 'Lookout');
  for (const part of city.parts) {
    if (part.track.length) continue;
    const arrivals = avenue && part.id === 'Arrivals';
    if (!arrivals && part.id !== 'Perimeter' && !part.id.endsWith(' / gallery bridges')) continue;
    if (arrivals) openArrivals(city);
    const openings = arrivals ? [doorway, liftSign] : cuts;
    const start = part.first * stride;
    const end = start + part.count * stride;
    let write = start;
    let run = start;
    const fragments: Fragment[] = [];
    for (let offset = start; offset < end; offset += triangle) {
      const a = offset,
        b = a + stride,
        last = b + stride;
      if (Math.max(vertices[a + 1]!, vertices[b + 1]!, vertices[last + 1]!) <= 0) continue;
      const minZ = Math.min(vertices[a + 2]!, vertices[b + 2]!, vertices[last + 2]!);
      const maxZ = Math.max(vertices[a + 2]!, vertices[b + 2]!, vertices[last + 2]!);
      if (minZ >= 72 || maxZ <= -72 || (minZ >= -24 && maxZ <= 24)) continue;
      const minX = Math.min(vertices[a]!, vertices[b]!, vertices[last]!);
      const maxX = Math.max(vertices[a]!, vertices[b]!, vertices[last]!);
      let faces: Polygon[] | undefined;
      for (const cut of openings) {
        if (minX >= cut.right || maxX <= cut.left || minZ >= cut.end || maxZ <= cut.start) continue;
        faces ??= [[vertices.slice(a, b), vertices.slice(b, last), vertices.slice(last, last + stride)]];
        const pieces: Polygon[] = [];
        for (const face of faces) subtract(face, cut.planes, pieces);
        faces = pieces;
        if (!faces.length) break;
      }
      if (!faces) continue;
      // Compact untouched runs first. Clipped faces can split into several
      // triangles, so emit them in the space freed by the whole part.
      vertices.copyWithin(write, run, offset);
      write += offset - run;
      run = offset + triangle;
      for (const face of faces) {
        for (let i = 2; i < face.length; i++) fragments.push([face[0]!, face[i - 1]!, face[i]!]);
      }
    }
    if (run === start) continue;
    vertices.copyWithin(write, run, end);
    write += end - run;
    const capacity = (end - write) / triangle;
    if (fragments.length > capacity) {
      fragments.sort((a, b) => doubleArea(b) - doubleArea(a));
      fragments.length = capacity;
    }
    for (const face of fragments) {
      for (const point of face) {
        vertices.set(point, write);
        write += stride;
      }
    }
    vertices.fill(0, write, end);
    part.count = (write - start) / stride;
  }

  // Remove only the beacons and plants attached to the old walls, leaving moving lights intact.
  const severed = (x: number, y: number, z: number) =>
    y > 0 && cuts.some(({ left, right, start, end }) => x > left && x < right && z > start && z < end);
  city.glows = city.glows.filter(([[x, y, z], , , , id]) => id !== null || !severed(x, y, z));
  city.flora = city.flora.filter(([x, y, z]) => !severed(x, y, z));
}
