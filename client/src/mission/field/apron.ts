// The relay footprint. Static until the room changes its crater list. Only the four-metre tiles
// touching a crater need small triangles, and only the blocks of tiles a new crater touches are built again.
// Every tile samples its part of the same peat painting.
import type { G, Picture } from '../render/g.ts';
import { cos, hypot, lerpPoint, sin, type V } from './kit.ts';

export interface Crater {
  readonly x: number;
  readonly z: number;
  readonly depth: number;
  readonly radius: number;
}

let dug: readonly Crater[] = [],
  revision = 0;

/** The revision for `craters` of what lies on the soil: it changes when, and only when, the crater list does. */
export function craterRevision(craters: readonly Crater[]): string {
  const same =
    craters.length === dug.length &&
    craters.every((c, i) => {
      const was = dug[i]!;
      return c.x === was.x && c.z === was.z && c.depth === was.depth && c.radius === was.radius;
    });
  if (!same) {
    dug = craters.map((c) => ({ ...c }));
    revision++;
  }
  return String(revision);
}

/** Whether `c` reaches the soil from `x` to `x` + 2 `half`, metres, in the row of tiles from `z`. */
const reaches = (c: Crater, x: number, half: number, z: number) =>
  Math.abs(c.x - x - half) <= c.radius + half && Math.abs(c.z - z - 2) <= c.radius + 2;

export function excavate(g: G, texture: Picture, rows: readonly Crater[], depth: (x: number, z: number) => number) {
  const piece = (x: number, z: number, n: number) => {
    const size = 4 / n;
    const point = (a: number, b: number): V => [a, 0.001 - depth(a, b), b];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = x + i * size,
          b = z + j * size,
          u = a + size,
          v = b + size;
        g.tile(texture, point(a, b), point(u, b), point(u, v), point(a, v), [
          (a + 48) / 96,
          (b + 145) / 60,
          (u + 48) / 96,
          (v + 145) / 60,
        ]);
      }
  };
  for (let z = -145; z < -85; z += 4)
    for (let left = -48; left < 48; left += 24) {
      const cuts = rows.filter((c) => reaches(c, left, 12, z));
      const dig = () => {
        for (let x = left; x < left + 24; x += 4) piece(x, z, cuts.some((c) => reaches(c, x, 2, z)) ? 12 : 1);
      };
      g.cache('raum-soil/' + left + '/' + z, dig, JSON.stringify(cuts));
    }
}

// Follow the buried signal bus from the ring to the relays. Split the field into bays without
// adding phantom cover inside the playable bounds. Lights are set flush with the service troughs.
export const routes = [
  [-36, -114],
  [34, -129],
] as const;
export function track(tx: number, tz: number, t: number) {
  const q = 1 - t;
  const x = 2 * t * q * tx * 0.39 + t * t * tx,
    z = -101 * q * q + 2 * t * q * (tz + 7) + t * t * tz;
  const a = Math.atan2((tz + 108) * q - 7 * t, tx * (0.39 * q + 0.61 * t));
  return { x, z, a };
}
const cables = routes.map(([tx, tz]) => ({
  tint: tx < 0 ? '#77e8de' : '#ffb662',
  points: Array.from({ length: 23 }, (_, i) => {
    const { x, z, a } = track(tx, tz, (i + 3) / 26);
    return [x - sin(a) * 2, z + cos(a) * 2] as const;
  }),
}));

export function relayTrail(g: G, depth: (x: number, z: number) => number) {
  for (const { tint, points } of cables) {
    let previous: V | undefined;
    for (const [i, [x, z]] of points.entries()) {
      const pos: V = [x, 0.05 - depth(x, z), z];
      if (previous) {
        g.rod(previous, pos, 0.063, '#211c20', 4);
        if (i % 3 === 0) {
          g.rod(lerpPoint(previous, pos, 0.34), lerpPoint(previous, pos, 0.65), 0.116, '#344144', 6);
          g.rod(lerpPoint(previous, pos, 0.44), lerpPoint(previous, pos, 0.55), 0.123, tint, 6);
        }
      }
      previous = pos;
    }
  }
}
export const fence = [
  [-45, -142, 90, 0, 21],
  [-45, -142, 0, 56, 12],
  [45, -142, 0, 56, 12],
  [-45, -86, 30, 0, 6],
  [15, -86, 30, 0, 6],
] as const;

// Keep eye-facing glows out of the static mesh. Signals chase outward, towards each relay.
export function fieldLights(g: G, t: number, depth: (x: number, z: number) => number) {
  for (const [x, z, dx, dz, count] of fence)
    for (let i = 0; i <= count; i += 5) {
      g.glow(x + (dx * i) / count, 2.94, z + (dz * i) / count, 1.62, '#ffad57', 0.56);
    }
  for (const { tint, points } of cables)
    for (let i = 3; i < points.length; i += 3) {
      const [a, b] = points[i - 1]!,
        [c, d] = points[i]!;
      const x = (a + c) * 0.5,
        z = (b + d) * 0.5;
      g.glow(x, 0.2 - depth(x, z), z, 1.02, tint, 0.34 + 0.76 * Math.max(0, cos(t * 3 - i * 0.42)) ** 4);
    }
}

/** What is left of a bay between the posts at `left` and `right`: stubs bent outward, and the footing in lumps. */
function torn(g: G, left: number, z: number, right: number) {
  for (const [x, way] of [
    [left, 1],
    [right, -1],
  ] as const) {
    g.rod([x, 0.62, z], [x + way * 0.62, 0.44, z - 0.95], 0.052, '#26262a', 4);
    g.rod([x, 1.13, z], [x + way * 0.4, 0.78, z - 1.12], 0.039, '#28272a', 4);
    g.box(x + way * 0.62, 0.11, z, 0.9, 0.24, 0.4, '#494344', way * 0.16, 0, way * 0.12);
  }
}

/** Draws the fence, but for the `open` bay of its north side once something has gone through it. */
export function perimeter(g: G, open = -1) {
  // Broken field fence is outside the walkable edge, low enough to see the squads beyond.
  for (const [side, [x, z, dx, dz, count]] of fence.entries()) {
    const length = hypot(dx, dz),
      angle = Math.atan2(-dz, dx);
    for (let i = 0; i <= count; i++) {
      const a = x + (dx * i) / count,
        b = z + (dz * i) / count,
        high = i % 5 === 0;
      const h = high ? 2.64 : 1.42 + 0.22 * cos(i);
      g.box(a, h / 2, b, 0.21, h, 0.32, '#333c42', angle);
      g.box(a, h - 0.14, b, 0.24, 0.13, 0.36, high ? '#ffb453' : '#ba7e40', angle);
      if (high) {
        g.box(a, h + 0.12, b, 0.31, 0.25, 0.39, '#181f24', angle);
        g.box(a, h + 0.23, b, 0.18, 0.05, 0.43, '#ffdc97', angle);
      }
      if (i === count) break;
      if (side === 0 && i === open) {
        torn(g, a, b, a + dx / count);
        continue;
      }
      const edge = i % 7 === 3;
      const X = a + dx / count,
        Z = b + dz / count;
      g.box((a + X) / 2, 0.12, (b + Z) / 2, length / count - 0.12, 0.28, 0.42, '#494344', angle);
      g.rod([a, 0.62, b], [X, edge ? 0.25 : 0.62, Z], 0.052, '#26262a', 4);
      g.rod([a, 1.13, b], [X, edge ? 0.41 : 1.13, Z], 0.039, '#28272a', 4);
      if (i % 4 === 1)
        g.box(a + (dx / count) * 0.19, 0.82, b + (dz / count) * 0.19, 0.81, 0.49, 0.07, '#99562c', angle);
    }
  }
}
