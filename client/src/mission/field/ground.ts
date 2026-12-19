// The basin's height. No terrain over the play volume. The continuous lanes join the convoy road, salvage tracks and
// damage apron without a concealed step.
import { abs, cl, cos, max, sin, sm } from './kit.ts';

/** On the apron, only a crater may change the ground. The same clearance applies to scenery. */
export function apron(x: number, z: number, margin = 0) {
  return abs(x) <= 48 + margin && z >= -145 - margin && z <= -85 + margin;
}
export const roadZ = -156;
function rawHeight(x: number, z: number): number {
  if (apron(x, z)) return 0;
  const pad = sm(max(abs(x) - 48, -145 - z, z + 85) / 13);
  const road = sm((abs(z - roadZ) - 6) / 8);
  // Low peat terraces fan into staggered mountain ranges past the city.
  const d = Math.hypot(x, z + 118);
  const swell = sm((d - 184) / 278);
  const ribs = sin(x * 0.022 + z * 0.008) + 0.75 * cos(z * 0.019 + x * 0.011) + 0.47 * sin(x * 0.042 - z * 0.025);
  const fold = (21 + 24 * abs(ribs) + 32 * sin(x * 0.014 - z * 0.031) ** 2) * swell;
  const foothills =
    1.28 +
    1.29 * sin(x * 0.135 + z * 0.13) +
    0.77 * sin(x * 0.073 - z * 0.685) +
    0.52 * cos(x * 0.413 + z * 0.15) +
    max(0, -z - 192) * 0.043 +
    max(0, abs(x) - 84) * 0.065;
  // Grade the firing line above the service road. Neither a berm nor a deep trough should
  // hide the soldiers when viewed from the relay fence.
  const firingLine = 1 - sm(Math.max(abs(x) - 43, abs(z + 185) - 10) / 15);
  const ledge = foothills * (1 - 0.86 * firingLine) + 1.53 * firingLine;
  return pad * (road + (1 - road) * sm((abs(x) - 150) / 64)) * (ledge + fold);
}

// Place edges exactly at the perimeter and the road. Keep small cells along the soldiers' line,
// then fall back to broad facets outside the district. The last ring is beyond the fog in every view.
function axis(breaks: readonly number[]) {
  const result: number[] = [breaks[0]!];
  for (let i = 1; i < breaks.length; i += 2) {
    const step = breaks[i]!,
      end = breaks[i + 1]!;
    for (let v = result[result.length - 1]! + step; v < end; v += step) result.push(v);
    result.push(end);
  }
  return result;
}
export const xs = axis([-920, 36, -300, 12, -150, 10, -100, 4, 100, 10, 150, 12, 300, 36, 920]),
  zs = axis([-980, 36, -305, 10, -205, 4, -162, 6, -150, 5, -145, 4, -85, 5, 25, 12, 185, 36, 880]);

// Plant roots, feet and muzzle positions sample the same triangles as the camera sees.
const elevation = zs.map((z) => xs.map((x) => rawHeight(x, z)));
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
  if (apron(x, z)) return 0;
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
