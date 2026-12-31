import type { Stand } from './structures.ts';

type XZ = readonly [number, number];

/** The two edges of a convex outline where it crosses the given local X. */
function span(points: readonly XZ[], x: number): XZ {
  let low = Infinity,
    high = -Infinity,
    [u, v] = points.at(-1)!;
  for (const [a, b] of points) {
    if (a > x !== u > x) {
      const z = v + ((x - u) / (a - u)) * (b - v);
      low = Math.min(low, z);
      high = Math.max(high, z);
    }
    u = a;
    v = b;
  }
  return [low, high];
}

/** Fit the existing upright solids to a horizontal section, keeping the corners of its bounding box clear.
 *  Narrower strips at the ends follow a round outline. The small overlap survives millimetre packing. */
export function fittedStrips(
  hull: readonly XZ[],
  bottom: number,
  top: number,
  yaw: number,
  contact: (stand: Stand) => void,
) {
  if (hull.length < 3) return;
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    points = hull.map(([x, z]): XZ => [x * c - z * s, z * c + x * s]);
  const xs = points.map(([x]) => x),
    zs = points.map(([, z]) => z),
    width = Math.max(...xs) - Math.min(...xs),
    depth = Math.max(...zs) - Math.min(...zs);
  // Slice across the longer dimension in the maker's own frame.
  const swap = Math.round(depth * 1e6) > Math.round(width * 1e6),
    row = swap ? points.map(([x, z]): XZ => [z, x]) : points,
    start = swap ? Math.min(...zs) : Math.min(...xs),
    size = Math.max(width, depth),
    mm = Math.round(size * 1000),
    count = mm < 2000 ? 1 : mm < 4000 ? 3 : mm < 8000 ? 5 : 7;
  const seam = (i: number) => start + size * (0.5 - 0.5 * Math.cos((Math.PI * i) / count));
  for (let i = 0; i < count; i++) {
    const a = seam(i),
      b = seam(i + 1),
      inset = (b - a) * (count === 1 ? 0.13 : 0.16),
      left = i ? a - 0.003 : a + inset,
      right = i + 1 < count ? b + 0.003 : b - inset;
    // Sample slightly in from both ends. A broad strip cut at its tips alone loses the
    // middle of the face, particularly on small boulders with just one or three strips.
    const cut = (b - a) * (count === 1 ? 0.23 : count === 3 ? 0.27 : 0.17),
      [a0, a1] = span(row, a + cut),
      [b0, b1] = span(row, b - cut),
      lo = Math.max(a0, b0),
      hi = Math.min(a1, b1);
    if (hi <= lo) continue;
    const along = (left + right) / 2,
      across = (lo + hi) / 2,
      [u, v] = swap ? [across, along] : [along, across];
    contact({
      x: u * c + v * s,
      y: (bottom + top) / 2,
      z: v * c - u * s,
      w: Math.max(0.16, swap ? hi - lo : right - left),
      h: top - bottom,
      d: Math.max(0.16, swap ? right - left : hi - lo),
      yaw,
    });
  }
}
