// The basin's height. No terrain over the play volume. The continuous lanes join the convoy road, salvage tracks and
// damage apron without a concealed step.
import { abs, cl, cos, max, sin, sm } from './kit.ts';

function rawHeight(x: number, z: number): number {
  const pad = sm(max(abs(x) - 24, -125 - z, z + 86) / 13) * sm((abs(z + 130) - 5) / 5);
  return (
    pad *
    (1.28 +
      1.29 * sin(x * 0.135 + z * 0.13) +
      0.77 * sin(x * 0.073 - z * 0.685) +
      0.52 * cos(x * 0.413 + z * 0.15) +
      max(0, -z - 157) * 0.076 +
      max(0, abs(x) - 84) * 0.115)
  );
}
const grid = (start: number, end: number, core: number, tail: number): number[] => {
  const v: number[] = [];
  for (let i = start; i < core; i += i < core - 45 ? 10 : 5) v.push(i);
  for (let i = core; i < tail; i += 2) v.push(i);
  for (let i = tail; i <= end; i += i > tail + 55 ? 10 : 5) v.push(i);
  return v;
};
/** The terrain mesh's columns and rows, metres: coarse on the hills, 2 m over the apron. */
export const xs = grid(-224, 224, -24, 24),
  zs = grid(-275, 115, -125, -85);

// Plant roots, feet and muzzle positions must sample the mesh the camera sees.
// Match its triangle diagonal, including the coarser hillside cells.
const elevation = zs.map((z) => xs.map((x) => (x >= -24 && x <= 24 && z >= -125 && z <= -85 ? 0 : rawHeight(x, z))));
function cell(grid: readonly number[], x: number): number {
  let a = 0,
    b = grid.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (x < grid[m]!) b = m;
    else a = m;
  }
  return a;
}
/** The ground's height at (x, z), metres: the terrain triangle under it, interpolated. Flat (0) over the apron. */
export function height(x: number, z: number): number {
  if (abs(x) <= 24 && z >= -125 && z <= -85) return 0;
  const i = cell(xs, x),
    j = cell(zs, z),
    a = elevation[j]!,
    b = elevation[j + 1]!;
  const u = cl((x - xs[i]!) / (xs[i + 1]! - xs[i]!)),
    v = cl((z - zs[j]!) / (zs[j + 1]! - zs[j]!));
  return u + v <= 1
    ? (1 - u - v) * a[i]! + u * a[i + 1]! + v * b[i]!
    : (u + v - 1) * b[i + 1]! + (1 - v) * a[i + 1]! + (1 - u) * b[i]!;
}
